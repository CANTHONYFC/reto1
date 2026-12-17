package service

import "rutas-optimas/internal/domain"

// PathFinder abstrae el motor de búsqueda de caminos mínimos (DIP / ISP).
type PathFinder interface {
	FindShortestPath(req domain.RouteRequest) (domain.RouteResult, error)
}

// RouteService implementa el caso de uso para calcular la ruta óptima de una grúa hacia un accidente.
type RouteService struct {
	finder PathFinder
}

// NewRouteService crea el caso de uso inyectando la abstracción PathFinder.
func NewRouteService(finder PathFinder) *RouteService {
	return &RouteService{finder: finder}
}

// CalculateOptimalRoute valida la solicitud de dominio y delega el cálculo al PathFinder.
func (s *RouteService) CalculateOptimalRoute(req domain.RouteRequest) (domain.RouteResult, error) {
	if err := req.Validate(); err != nil {
		return domain.RouteResult{}, err
	}
	return s.finder.FindShortestPath(req)
}
