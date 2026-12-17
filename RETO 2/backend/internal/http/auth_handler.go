package http

import (
	"errors"
	"log"
	stdhttp "net/http"

	"rutas-optimas/internal/domain"
	"rutas-optimas/internal/service"
)

// Authenticator define la interfaz mínima que consume AuthHandler (DIP / ISP).
type Authenticator interface {
	Login(username, password string) (service.AuthToken, error)
}

// AuthHandler maneja las peticiones de autenticación JWT.
type AuthHandler struct {
	authenticator Authenticator
}

// NewAuthHandler crea un AuthHandler con su servicio de autenticación inyectado.
func NewAuthHandler(authenticator Authenticator) *AuthHandler {
	return &AuthHandler{authenticator: authenticator}
}

// Login maneja POST /v1/auth/login.
func (h *AuthHandler) Login(w stdhttp.ResponseWriter, r *stdhttp.Request) {
	var reqDTO LoginRequestDTO
	if err := decodeJSONBody(w, r, &reqDTO); err != nil {
		writeError(w, stdhttp.StatusBadRequest, errTitleBadRequest, err.Error())
		return
	}

	token, err := h.authenticator.Login(reqDTO.Username, reqDTO.Password)
	if err != nil {
		var valErr *domain.ValidationError
		if errors.As(err, &valErr) || errors.Is(err, domain.ErrInvalidInput) {
			writeError(w, stdhttp.StatusBadRequest, errTitleBadRequest, err.Error())
			return
		}
		if errors.Is(err, domain.ErrInvalidCredentials) {
			writeError(w, stdhttp.StatusUnauthorized, errTitleUnauthorized, "Credenciales inválidas.")
			return
		}
		log.Printf("[%s %s] Error interno generando token JWT: %v", r.Method, r.URL.Path, err)
		writeError(
			w,
			stdhttp.StatusInternalServerError,
			errTitleInternalServer,
			"Ocurrió un error interno inesperado. Intente nuevamente más tarde.",
		)
		return
	}

	writeJSON(w, stdhttp.StatusOK, ToLoginResponseDTO(token))
}
