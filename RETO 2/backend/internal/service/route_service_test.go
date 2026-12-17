package service_test

import (
	"errors"
	"testing"

	"rutas-optimas/internal/domain"
	"rutas-optimas/internal/service"
)

type stubPathFinder struct {
	called bool
	result domain.RouteResult
	err    error
}

func (s *stubPathFinder) FindShortestPath(_ domain.RouteRequest) (domain.RouteResult, error) {
	s.called = true
	return s.result, s.err
}

func TestRouteService_DelegaAlPathFinderConEntradaValida(t *testing.T) {
	expected := domain.RouteResult{
		FromDepot: "A",
		To:        "B",
		Path:      []string{"A", "B"},
		Distance:  5,
	}
	stub := &stubPathFinder{result: expected}
	svc := service.NewRouteService(stub)

	res, err := svc.CalculateOptimalRoute(domain.RouteRequest{
		AccidentLocation: "B",
		Depots:           []string{"A"},
		Graph:            domain.Graph{"A": {"B": 5}, "B": {"A": 5}},
	})
	if err != nil {
		t.Fatalf("no se esperaba error: %v", err)
	}
	if !stub.called {
		t.Fatalf("se esperaba invocar al PathFinder inyectado")
	}
	if res.FromDepot != expected.FromDepot || res.Distance != expected.Distance {
		t.Fatalf("resultado inesperado: %+v", res)
	}
}

func TestRouteService_RechazaEntradaInvalidaAntesDeLlamarPathFinder(t *testing.T) {
	stub := &stubPathFinder{}
	svc := service.NewRouteService(stub)

	_, err := svc.CalculateOptimalRoute(domain.RouteRequest{
		AccidentLocation: "",
		Depots:           []string{"A"},
		Graph:            domain.Graph{"A": {"B": 5}},
	})
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("se esperaba ErrInvalidInput, se obtuvo: %v", err)
	}
	if stub.called {
		t.Fatalf("no debía invocarse el PathFinder cuando falla la validación")
	}
}
