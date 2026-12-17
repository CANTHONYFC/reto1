package http

import stdhttp "net/http"

// RouterOptions agrupa las dependencias inyectadas para construir el enrutador HTTP.
type RouterOptions struct {
	AuthHandler    *AuthHandler
	RouteHandler   *RouteHandler
	TokenValidator TokenValidator
	CORSOrigins    []string
}

// NewRouter registra todas las rutas versionadas (/v1), healthcheck, Swagger UI y middlewares.
func NewRouter(opts RouterOptions) stdhttp.Handler {
	mux := stdhttp.NewServeMux()

	// Healthcheck público
	mux.HandleFunc("GET /health", func(w stdhttp.ResponseWriter, _ *stdhttp.Request) {
		writeJSON(w, stdhttp.StatusOK, HealthResponseDTO{Status: "ok"})
	})

	// Documentación OpenAPI / Swagger UI pública (con botón Authorize)
	mux.HandleFunc("GET /documentation", func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		stdhttp.Redirect(w, r, "/documentation/index.html", stdhttp.StatusMovedPermanently)
	})
	mux.HandleFunc("GET /swagger", func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		stdhttp.Redirect(w, r, "/documentation/index.html", stdhttp.StatusMovedPermanently)
	})
	mux.HandleFunc("GET /documentation/openapi.json", OpenAPIHandler)
	mux.Handle("GET /documentation/", SwaggerUIHandler())

	// Autenticación JWT pública
	mux.HandleFunc("POST /v1/auth/login", opts.AuthHandler.Login)

	// Endpoints protegidos con JWT Bearer
	jwtGuard := JWTAuthMiddleware(opts.TokenValidator)
	mux.Handle("POST /v1/routes/optimal", jwtGuard(stdhttp.HandlerFunc(opts.RouteHandler.CalculateOptimal)))

	// Cadena global de middlewares: Recovery -> CORS -> Mux
	return RecoveryMiddleware(CORSMiddleware(opts.CORSOrigins)(mux))
}
