package http

import (
	"rutas-optimas/internal/domain"
	"rutas-optimas/internal/service"
)

// ToDomainRouteRequest convierte el DTO HTTP de entrada al modelo puro de dominio.
func ToDomainRouteRequest(dto OptimalRouteRequestDTO) domain.RouteRequest {
	var depots []string
	if dto.Depots != nil {
		depots = make([]string, len(dto.Depots))
		copy(depots, dto.Depots)
	}

	var graph domain.Graph
	if dto.Graph != nil {
		graph = make(domain.Graph, len(dto.Graph))
		for node, neighbors := range dto.Graph {
			copiedNeighbors := make(map[string]float64, len(neighbors))
			for neighbor, dist := range neighbors {
				copiedNeighbors[neighbor] = dist
			}
			graph[node] = copiedNeighbors
		}
	}

	return domain.RouteRequest{
		AccidentLocation: dto.AccidentLocation,
		Depots:           depots,
		Graph:            graph,
	}
}

// ToOptimalRouteResponseDTO convierte el resultado de dominio al DTO HTTP de salida.
func ToOptimalRouteResponseDTO(result domain.RouteResult) OptimalRouteResponseDTO {
	path := make([]string, len(result.Path))
	copy(path, result.Path)

	return OptimalRouteResponseDTO{
		FromDepot: result.FromDepot,
		To:        result.To,
		Path:      path,
		Distance:  result.Distance,
	}
}

// ToLoginResponseDTO convierte el token emitido por AuthService al DTO HTTP de respuesta.
func ToLoginResponseDTO(token service.AuthToken) LoginResponseDTO {
	return LoginResponseDTO{
		AccessToken: token.AccessToken,
		TokenType:   token.TokenType,
		ExpiresIn:   token.ExpiresIn,
	}
}
