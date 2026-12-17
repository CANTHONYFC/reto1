package http

import (
	"context"
	"log"
	stdhttp "net/http"
	"strings"
)

type contextKey string

const authUserContextKey contextKey = "auth_user"

// TokenValidator define el contrato mínimo que requiere el middleware JWT (ISP).
type TokenValidator interface {
	Validate(tokenString string) (string, error)
}

// JWTAuthMiddleware exige un encabezado "Authorization: Bearer <token>" válido.
func JWTAuthMiddleware(validator TokenValidator) func(stdhttp.Handler) stdhttp.Handler {
	return func(next stdhttp.Handler) stdhttp.Handler {
		return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
			authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
			if authHeader == "" {
				writeError(w, stdhttp.StatusUnauthorized, errTitleUnauthorized, "Falta el encabezado Authorization con token Bearer.")
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
				writeError(w, stdhttp.StatusUnauthorized, errTitleUnauthorized, "Formato de autorización inválido. Use: Bearer <token>.")
				return
			}

			user, err := validator.Validate(strings.TrimSpace(parts[1]))
			if err != nil {
				writeError(w, stdhttp.StatusUnauthorized, errTitleUnauthorized, "Token JWT inválido o expirado.")
				return
			}

			ctx := context.WithValue(r.Context(), authUserContextKey, user)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// CORSMiddleware habilita CORS para los orígenes configurados y responde preflight OPTIONS.
func CORSMiddleware(allowedOrigins []string) func(stdhttp.Handler) stdhttp.Handler {
	allowedSet := make(map[string]struct{}, len(allowedOrigins))
	allowAll := false
	for _, origin := range allowedOrigins {
		if origin == "*" {
			allowAll = true
		}
		allowedSet[origin] = struct{}{}
	}

	return func(next stdhttp.Handler) stdhttp.Handler {
		return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
			origin := r.Header.Get("Origin")
			if origin != "" {
				_, permitted := allowedSet[origin]
				if allowAll {
					w.Header().Set("Access-Control-Allow-Origin", "*")
				} else if permitted {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Set("Vary", "Origin")
				}
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, X-Requested-With")
			}

			if r.Method == stdhttp.MethodOptions {
				w.WriteHeader(stdhttp.StatusNoContent)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// RecoveryMiddleware captura pánicos inesperados, registra el detalle internamente y responde 500 genérico.
func RecoveryMiddleware(next stdhttp.Handler) stdhttp.Handler {
	return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("[%s %s] Error interno inesperado (panic): %v", r.Method, r.URL.Path, rec)
				writeError(
					w,
					stdhttp.StatusInternalServerError,
					errTitleInternalServer,
					"Ocurrió un error interno inesperado. Intente nuevamente más tarde.",
				)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
