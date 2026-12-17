package http

import (
	"errors"
	"log"
	stdhttp "net/http"

	"rutas-optimas/internal/domain"
)

// OptimalRouteCalculator define la interfaz mínima que consume RouteHandler (DIP / ISP).
type OptimalRouteCalculator interface {
	CalculateOptimalRoute(req domain.RouteRequest) (domain.RouteResult, error)
}

// RouteHandler maneja las peticiones HTTP de cálculo de rutas óptimas.
type RouteHandler struct {
	calculator OptimalRouteCalculator
}

// NewRouteHandler crea un RouteHandler con su caso de uso inyectado.
func NewRouteHandler(calculator OptimalRouteCalculator) *RouteHandler {
	return &RouteHandler{calculator: calculator}
}

// CalculateOptimal maneja POST /v1/routes/optimal.
func (h *RouteHandler) CalculateOptimal(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	var reqDTO OptimalRouteRequestDTO
	if err := decodeJSONBody(w, r, &reqDTO); err != nil {
		writeError(w, stdhttp.StatusBadRequest, errTitleBadRequest, err.Error())
		return
	}

	domainReq := ToDomainRouteRequest(reqDTO)
	result, err := h.calculator.CalculateOptimalRoute(domainReq)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	writeJSON(w, stdhttp.StatusOK, ToOptimalRouteResponseDTO(result))
}

func (h *RouteHandler) handleError(w stdhttp.ResponseWriter, r *stdhttp.Request, err error) {
	var valErr *domain.ValidationError
	if errors.As(err, &valErr) {
		writeError(w, stdhttp.StatusBadRequest, errTitleBadRequest, valErr.Error(), valErr.Details...)
		return
	}

	if errors.Is(err, domain.ErrInvalidInput) ||
		errors.Is(err, domain.ErrNegativeDistance) ||
		errors.Is(err, domain.ErrNodeNotFound) {
		writeError(w, stdhttp.StatusBadRequest, errTitleBadRequest, err.Error())
		return
	}

	if errors.Is(err, domain.ErrUnreachable) {
		writeError(w, stdhttp.StatusUnprocessableEntity, errTitleUnprocessableEntity, err.Error())
		return
	}

	log.Printf("[%s %s] Error interno inesperado: %v", r.Method, r.URL.Path, err)
	writeError(
		w,
		stdhttp.StatusInternalServerError,
		errTitleInternalServer,
		"Ocurrió un error interno inesperado. Intente nuevamente más tarde.",
	)
}
