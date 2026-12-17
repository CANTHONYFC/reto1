package domain

import "container/heap"

// DijkstraFinder implementa el cálculo de ruta mínima multiorigen con cola de prioridad (container/heap).
type DijkstraFinder struct{}

// NewDijkstraFinder crea una nueva instancia del motor Dijkstra.
func NewDijkstraFinder() *DijkstraFinder {
	return &DijkstraFinder{}
}

type pqItem struct {
	node      string
	dist      float64
	originIdx int
}

type priorityQueue []pqItem

func (pq priorityQueue) Len() int { return len(pq) }

// Less ordena por menor distancia acumulada; en caso de empate gana la primera base de la lista (menor originIdx).
func (pq priorityQueue) Less(i, j int) bool {
	if pq[i].dist != pq[j].dist {
		return pq[i].dist < pq[j].dist
	}
	return pq[i].originIdx < pq[j].originIdx
}

func (pq priorityQueue) Swap(i, j int) { pq[i], pq[j] = pq[j], pq[i] }

func (pq *priorityQueue) Push(x any) {
	*pq = append(*pq, x.(pqItem))
}

func (pq *priorityQueue) Pop() any {
	old := *pq
	n := len(old)
	item := old[n-1]
	*pq = old[:n-1]
	return item
}

type nodeState struct {
	dist      float64
	originIdx int
	parent    string
}

// FindShortestPath ejecuta Dijkstra multiorigen desde todas las bases hacia accidentLocation.
// Reglas:
//   - Valida el grafo y los nodos mediante RouteRequest.Validate().
//   - En empate de distancia mínima, gana la primera base que aparece en req.Depots.
//   - Devuelve UnreachableError (envuelve ErrUnreachable) si ninguna base alcanza el accidente.
func (f *DijkstraFinder) FindShortestPath(req RouteRequest) (RouteResult, error) {
	if err := req.Validate(); err != nil {
		return RouteResult{}, err
	}

	best := make(map[string]nodeState, len(req.Graph))
	pq := &priorityQueue{}
	heap.Init(pq)

	// Inicialización multiorigen preservando el orden de prioridad de req.Depots.
	// Si una misma base se repite en la lista, conserva su primer índice (mayor prioridad).
	for idx, depot := range req.Depots {
		if _, exists := best[depot]; exists {
			continue
		}
		best[depot] = nodeState{
			dist:      0,
			originIdx: idx,
			parent:    "",
		}
		heap.Push(pq, pqItem{
			node:      depot,
			dist:      0,
			originIdx: idx,
		})
	}

	for pq.Len() > 0 {
		current := heap.Pop(pq).(pqItem)
		state := best[current.node]

		// Descartar entradas obsoletas en la cola de prioridad.
		if current.dist > state.dist || (current.dist == state.dist && current.originIdx > state.originIdx) {
			continue
		}

		// Al extraer el destino en orden óptimo (dist, originIdx), el resultado es definitivo.
		if current.node == req.AccidentLocation {
			path := reconstructPath(current.node, best)
			return RouteResult{
				FromDepot: req.Depots[current.originIdx],
				To:        req.AccidentLocation,
				Path:      path,
				Distance:  current.dist,
			}, nil
		}

		for neighbor, weight := range req.Graph[current.node] {
			newDist := current.dist + weight
			prev, seen := best[neighbor]

			if !seen || newDist < prev.dist || (newDist == prev.dist && current.originIdx < prev.originIdx) {
				best[neighbor] = nodeState{
					dist:      newDist,
					originIdx: current.originIdx,
					parent:    current.node,
				}
				heap.Push(pq, pqItem{
					node:      neighbor,
					dist:      newDist,
					originIdx: current.originIdx,
				})
			}
		}
	}

	return RouteResult{}, &UnreachableError{
		Target: req.AccidentLocation,
		Depots: req.Depots,
	}
}

func reconstructPath(target string, states map[string]nodeState) []string {
	var reversed []string
	for curr := target; curr != ""; curr = states[curr].parent {
		reversed = append(reversed, curr)
	}

	path := make([]string, len(reversed))
	for i := range reversed {
		path[i] = reversed[len(reversed)-1-i]
	}
	return path
}
