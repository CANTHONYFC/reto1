package http

import (
	_ "embed"
	stdhttp "net/http"

	httpSwagger "github.com/swaggo/http-swagger/v2"
)

//go:embed openapi.json
var openAPISpec []byte

// OpenAPIHandler devuelve la especificación OpenAPI 3.0.3 embebida en el binario.
func OpenAPIHandler(w stdhttp.ResponseWriter, _ *stdhttp.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(stdhttp.StatusOK)
	_, _ = w.Write(openAPISpec)
}

// SwaggerUIHandler expone Swagger UI apuntando de forma relativa a openapi.json (funciona directo o tras Nginx).
func SwaggerUIHandler() stdhttp.HandlerFunc {
	return httpSwagger.Handler(
		httpSwagger.URL("openapi.json"),
		httpSwagger.PersistAuthorization(true),
	)
}
