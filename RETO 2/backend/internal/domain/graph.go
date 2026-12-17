package domain

import (
	"fmt"
	"math"
	"strings"
)

// Graph representa un grafo ponderado mediante lista de adyacencia: origen -> destino -> distancia.
// No depende de distritos fijos ni de capas de transporte.
type Graph map[string]map[string]float64

// RouteRequest contiene los datos de dominio necesarios para calcular la ruta óptima multiorigen.
type RouteRequest struct {
	AccidentLocation string
	Depots           []string
	Graph            Graph
}

// RouteResult representa el resultado de dominio de la ruta más corta encontrada.
type RouteResult struct {
	FromDepot string
	To        string
	Path      []string
	Distance  float64
}

// Nodes devuelve el conjunto de todos los nodos existentes en el grafo
// (claves principales y destinos referenciados en sus listas de adyacencia).
func (g Graph) Nodes() map[string]struct{} {
	nodes := make(map[string]struct{}, len(g))
	for from, neighbors := range g {
		nodes[from] = struct{}{}
		for to := range neighbors {
			nodes[to] = struct{}{}
		}
	}
	return nodes
}

// Validate verifica invariantes de dominio: campos obligatorios, pesos no negativos y existencia de nodos.
func (r RouteRequest) Validate() error {
	if strings.TrimSpace(r.AccidentLocation) == "" {
		return NewValidationError(
			ErrInvalidInput,
			`El campo "accidentLocation" es obligatorio y no puede estar vacío.`,
			`accidentLocation debe ser un texto no vacío`,
		)
	}

	if len(r.Depots) == 0 {
		return NewValidationError(
			ErrInvalidInput,
			`El campo "depots" es obligatorio y debe incluir al menos una base.`,
			`depots debe contener al menos un elemento`,
		)
	}

	for idx, depot := range r.Depots {
		if strings.TrimSpace(depot) == "" {
			return NewValidationError(
				ErrInvalidInput,
				fmt.Sprintf(`El elemento depots[%d] no puede estar vacío.`, idx),
				fmt.Sprintf(`depots[%d] contiene un nombre de nodo vacío`, idx),
			)
		}
	}

	if len(r.Graph) == 0 {
		return NewValidationError(
			ErrInvalidInput,
			`El campo "graph" es obligatorio y debe contener al menos un nodo.`,
			`graph no puede estar vacío`,
		)
	}

	var negativeDetails []string
	for from, neighbors := range r.Graph {
		if strings.TrimSpace(from) == "" {
			return NewValidationError(
				ErrInvalidInput,
				`El grafo contiene un nombre de nodo origen vacío.`,
				`Las claves de "graph" no pueden estar vacías`,
			)
		}

		for to, weight := range neighbors {
			if strings.TrimSpace(to) == "" {
				return NewValidationError(
					ErrInvalidInput,
					fmt.Sprintf(`El nodo %q contiene un vecino con nombre vacío.`, from),
					fmt.Sprintf(`Vecino vacío en graph[%q]`, from),
				)
			}

			if math.IsNaN(weight) || math.IsInf(weight, 0) {
				return NewValidationError(
					ErrInvalidInput,
					fmt.Sprintf(`La distancia de %q a %q debe ser un número finito válido.`, from, to),
					fmt.Sprintf(`Arista %q -> %q con valor no finito`, from, to),
				)
			}

			if weight < 0 {
				negativeDetails = append(
					negativeDetails,
					fmt.Sprintf(`Arista %q -> %q tiene distancia negativa (%v)`, from, to, weight),
				)
			}
		}
	}

	if len(negativeDetails) > 0 {
		return NewValidationError(
			ErrNegativeDistance,
			`El grafo contiene distancias negativas. El algoritmo de Dijkstra requiere pesos mayores o iguales a 0.`,
			negativeDetails...,
		)
	}

	nodes := r.Graph.Nodes()
	var missingNodes []string

	if _, exists := nodes[r.AccidentLocation]; !exists {
		missingNodes = append(
			missingNodes,
			fmt.Sprintf(`accidentLocation %q no existe en el grafo`, r.AccidentLocation),
		)
	}

	seenMissingDepot := make(map[string]struct{})
	for _, depot := range r.Depots {
		if _, exists := nodes[depot]; !exists {
			if _, alreadyReported := seenMissingDepot[depot]; !alreadyReported {
				seenMissingDepot[depot] = struct{}{}
				missingNodes = append(
					missingNodes,
					fmt.Sprintf(`La base %q no existe en el grafo`, depot),
				)
			}
		}
	}

	if len(missingNodes) > 0 {
		return NewValidationError(
			ErrNodeNotFound,
			`Uno o más nodos indicados no existen en el grafo.`,
			missingNodes...,
		)
	}

	return nil
}
