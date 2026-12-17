package domain_test

import (
	"errors"
	"reflect"
	"testing"

	"rutas-optimas/internal/domain"
)

func limaSampleGraph() domain.Graph {
	return domain.Graph{
		"Miraflores": {"San Isidro": 7, "Barranco": 3},
		"San Isidro": {"Miraflores": 7, "Lince": 4},
		"Barranco":   {"Miraflores": 3, "Surco": 5},
		"Lince":      {"San Isidro": 4, "Surco": 6},
		"Surco":      {"Barranco": 5, "Lince": 6, "Ate": 10},
		"Ate":        {"Surco": 10},
	}
}

func TestDijkstra_CasoEjemploLima(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	result, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "San Isidro",
		Depots:           []string{"Miraflores", "Ate"},
		Graph:            limaSampleGraph(),
	})
	if err != nil {
		t.Fatalf("no se esperaba error, se obtuvo: %v", err)
	}

	expectedPath := []string{"Miraflores", "San Isidro"}
	if result.FromDepot != "Miraflores" {
		t.Errorf("fromDepot esperado = Miraflores, obtenido = %s", result.FromDepot)
	}
	if result.To != "San Isidro" {
		t.Errorf("to esperado = San Isidro, obtenido = %s", result.To)
	}
	if !reflect.DeepEqual(result.Path, expectedPath) {
		t.Errorf("path esperado = %v, obtenido = %v", expectedPath, result.Path)
	}
	if result.Distance != 7 {
		t.Errorf("distance esperada = 7, obtenida = %v", result.Distance)
	}
}

func TestDijkstra_MultiSaltoMasCortoQueAristaDirecta(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	graph := domain.Graph{
		"BaseA":  {"Destino": 20, "Puente": 4},
		"Puente": {"Centro": 5},
		"Centro": {"Destino": 3},
		"BaseB":  {"Destino": 15},
	}

	result, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "Destino",
		Depots:           []string{"BaseA", "BaseB"},
		Graph:            graph,
	})
	if err != nil {
		t.Fatalf("no se esperaba error, se obtuvo: %v", err)
	}

	expectedPath := []string{"BaseA", "Puente", "Centro", "Destino"}
	if result.FromDepot != "BaseA" || result.Distance != 12 || !reflect.DeepEqual(result.Path, expectedPath) {
		t.Fatalf("resultado inesperado: %+v", result)
	}
}

func TestDijkstra_EmpateGanaPrimeraBaseDeLaLista(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	// Ambas bases (Surco y Miraflores) llegan a Lince con distancia 11:
	//   - Miraflores -> San Isidro (7) -> Lince (4) = 11
	//   - Surco -> Lince (6) -> no, ajustemos un grafo simétrico exacto:
	//   - BaseUno -> IntermedioA (4) -> Accidente (6) = 10
	//   - BaseDos -> IntermedioB (5) -> Accidente (5) = 10
	tieGraph := domain.Graph{
		"BaseUno":     {"IntermedioA": 4},
		"IntermedioA": {"Accidente": 6},
		"BaseDos":     {"IntermedioB": 5},
		"IntermedioB": {"Accidente": 5},
		"Accidente":   {},
	}

	t.Run("gana BaseUno cuando está primera en depots", func(t *testing.T) {
		result, err := finder.FindShortestPath(domain.RouteRequest{
			AccidentLocation: "Accidente",
			Depots:           []string{"BaseUno", "BaseDos"},
			Graph:            tieGraph,
		})
		if err != nil {
			t.Fatalf("no se esperaba error, se obtuvo: %v", err)
		}
		if result.FromDepot != "BaseUno" {
			t.Errorf("en empate debe ganar BaseUno, se obtuvo %s", result.FromDepot)
		}
		if result.Distance != 10 {
			t.Errorf("distancia esperada = 10, obtenida = %v", result.Distance)
		}
		expectedPath := []string{"BaseUno", "IntermedioA", "Accidente"}
		if !reflect.DeepEqual(result.Path, expectedPath) {
			t.Errorf("path esperado = %v, obtenido = %v", expectedPath, result.Path)
		}
	})

	t.Run("gana BaseDos cuando está primera en depots", func(t *testing.T) {
		result, err := finder.FindShortestPath(domain.RouteRequest{
			AccidentLocation: "Accidente",
			Depots:           []string{"BaseDos", "BaseUno"},
			Graph:            tieGraph,
		})
		if err != nil {
			t.Fatalf("no se esperaba error, se obtuvo: %v", err)
		}
		if result.FromDepot != "BaseDos" {
			t.Errorf("en empate debe ganar BaseDos, se obtuvo %s", result.FromDepot)
		}
		if result.Distance != 10 {
			t.Errorf("distancia esperada = 10, obtenida = %v", result.Distance)
		}
		expectedPath := []string{"BaseDos", "IntermedioB", "Accidente"}
		if !reflect.DeepEqual(result.Path, expectedPath) {
			t.Errorf("path esperado = %v, obtenido = %v", expectedPath, result.Path)
		}
	})
}

func TestDijkstra_EmpateConCaminoCompartido(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	// Ambas bases llegan a NodoComun con distancia 3, y de allí a Accidente con 4 (total 7).
	graph := domain.Graph{
		"BasePrimera": {"NodoComun": 3},
		"BaseSegunda": {"NodoComun": 3},
		"NodoComun":   {"Accidente": 4},
		"Accidente":   {},
	}

	result, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "Accidente",
		Depots:           []string{"BasePrimera", "BaseSegunda"},
		Graph:            graph,
	})
	if err != nil {
		t.Fatalf("no se esperaba error, se obtuvo: %v", err)
	}
	if result.FromDepot != "BasePrimera" || result.Distance != 7 {
		t.Fatalf("esperado BasePrimera distancia 7, obtenido: %+v", result)
	}
}

func TestDijkstra_Inalcanzable(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	disconnectedGraph := domain.Graph{
		"Miraflores": {"Barranco": 3},
		"Barranco":   {"Miraflores": 3},
		"Ate":        {"Santa Anita": 4},
		"Santa Anita": {"Ate": 4},
	}

	_, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "Ate",
		Depots:           []string{"Miraflores", "Barranco"},
		Graph:            disconnectedGraph,
	})
	if !errors.Is(err, domain.ErrUnreachable) {
		t.Fatalf("se esperaba ErrUnreachable, se obtuvo: %v", err)
	}
}

func TestDijkstra_AccidenteEnUnaBase(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	result, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "Ate",
		Depots:           []string{"Miraflores", "Ate"},
		Graph:            limaSampleGraph(),
	})
	if err != nil {
		t.Fatalf("no se esperaba error, se obtuvo: %v", err)
	}

	expectedPath := []string{"Ate"}
	if result.FromDepot != "Ate" {
		t.Errorf("fromDepot esperado = Ate, obtenido = %s", result.FromDepot)
	}
	if result.To != "Ate" {
		t.Errorf("to esperado = Ate, obtenido = %s", result.To)
	}
	if !reflect.DeepEqual(result.Path, expectedPath) {
		t.Errorf("path esperado = %v, obtenido = %v", expectedPath, result.Path)
	}
	if result.Distance != 0 {
		t.Errorf("distance esperada = 0, obtenida = %v", result.Distance)
	}
}

func TestDijkstra_DistanciasNegativas(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	graph := domain.Graph{
		"Miraflores": {"San Isidro": -5, "Barranco": 3},
		"San Isidro": {"Miraflores": 7},
		"Barranco":   {"Miraflores": 3},
	}

	_, err := finder.FindShortestPath(domain.RouteRequest{
		AccidentLocation: "San Isidro",
		Depots:           []string{"Miraflores"},
		Graph:            graph,
	})
	if !errors.Is(err, domain.ErrNegativeDistance) {
		t.Fatalf("se esperaba ErrNegativeDistance, se obtuvo: %v", err)
	}
}

func TestDijkstra_NodosInexistentesYEntradasInvalidas(t *testing.T) {
	finder := domain.NewDijkstraFinder()

	tests := []struct {
		name    string
		req     domain.RouteRequest
		wantErr error
	}{
		{
			name: "accidente inexistente en grafo",
			req: domain.RouteRequest{
				AccidentLocation: "Callao",
				Depots:           []string{"Miraflores"},
				Graph:            limaSampleGraph(),
			},
			wantErr: domain.ErrNodeNotFound,
		},
		{
			name: "base inexistente en grafo",
			req: domain.RouteRequest{
				AccidentLocation: "San Isidro",
				Depots:           []string{"Miraflores", "Comas"},
				Graph:            limaSampleGraph(),
			},
			wantErr: domain.ErrNodeNotFound,
		},
		{
			name: "accidentLocation vacío",
			req: domain.RouteRequest{
				AccidentLocation: "   ",
				Depots:           []string{"Miraflores"},
				Graph:            limaSampleGraph(),
			},
			wantErr: domain.ErrInvalidInput,
		},
		{
			name: "depots vacío",
			req: domain.RouteRequest{
				AccidentLocation: "San Isidro",
				Depots:           []string{},
				Graph:            limaSampleGraph(),
			},
			wantErr: domain.ErrInvalidInput,
		},
		{
			name: "grafo vacío",
			req: domain.RouteRequest{
				AccidentLocation: "San Isidro",
				Depots:           []string{"Miraflores"},
				Graph:            domain.Graph{},
			},
			wantErr: domain.ErrInvalidInput,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := finder.FindShortestPath(tc.req)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("error esperado %v, obtenido %v", tc.wantErr, err)
			}
		})
	}
}
