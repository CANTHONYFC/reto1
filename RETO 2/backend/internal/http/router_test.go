package http_test

import (
	"bytes"
	"encoding/json"
	stdhttp "net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"rutas-optimas/internal/domain"
	apphttp "rutas-optimas/internal/http"
	"rutas-optimas/internal/service"
)

func setupTestRouter() stdhttp.Handler {
	finder := domain.NewDijkstraFinder()
	routeSvc := service.NewRouteService(finder)
	jwtProvider := apphttp.NewJWTProvider("test-super-secret-jwt-key-32-chars!!", 3600)
	authSvc := service.NewAuthService("admin", "Admin123!", jwtProvider)

	return apphttp.NewRouter(apphttp.RouterOptions{
		AuthHandler:    apphttp.NewAuthHandler(authSvc),
		RouteHandler:   apphttp.NewRouteHandler(routeSvc),
		TokenValidator: jwtProvider,
		CORSOrigins:    []string{"http://localhost:8080"},
	})
}

func obtainTestToken(t *testing.T, router stdhttp.Handler) string {
	t.Helper()

	body := `{"username":"admin","password":"Admin123!"}`
	req := httptest.NewRequest(stdhttp.MethodPost, "/v1/auth/login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != stdhttp.StatusOK {
		t.Fatalf("esperado 200 en login, obtenido %d: %s", rec.Code, rec.Body.String())
	}

	var resp apphttp.LoginResponseDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("error parseando respuesta de login: %v", err)
	}
	if resp.AccessToken == "" || resp.TokenType != "Bearer" {
		t.Fatalf("respuesta de login inválida: %+v", resp)
	}
	return resp.AccessToken
}

func TestRouter_HealthAndOpenAPI(t *testing.T) {
	router := setupTestRouter()

	req := httptest.NewRequest(stdhttp.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != stdhttp.StatusOK {
		t.Fatalf("esperado 200 en /health, obtenido %d", rec.Code)
	}

	reqSpec := httptest.NewRequest(stdhttp.MethodGet, "/documentation/openapi.json", nil)
	recSpec := httptest.NewRecorder()
	router.ServeHTTP(recSpec, reqSpec)
	if recSpec.Code != stdhttp.StatusOK {
		t.Fatalf("esperado 200 en /documentation/openapi.json, obtenido %d", recSpec.Code)
	}
}

func TestRouter_AuthLoginYProteccionJWT(t *testing.T) {
	router := setupTestRouter()

	t.Run("rechaza credenciales incorrectas con 401", func(t *testing.T) {
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/auth/login", bytes.NewBufferString(`{"username":"admin","password":"bad"}`))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != stdhttp.StatusUnauthorized {
			t.Fatalf("esperado 401, obtenido %d", rec.Code)
		}
	})

	t.Run("rechaza POST /v1/routes/optimal sin token con 401", func(t *testing.T) {
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(`{}`))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != stdhttp.StatusUnauthorized {
			t.Fatalf("esperado 401 sin JWT, obtenido %d", rec.Code)
		}
	})

	t.Run("rechaza token inválido con 401", func(t *testing.T) {
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(`{}`))
		req.Header.Set("Authorization", "Bearer token-invalido")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != stdhttp.StatusUnauthorized {
			t.Fatalf("esperado 401 con JWT inválido, obtenido %d", rec.Code)
		}
	})
}

func TestRouter_OptimalRouteEndpoints(t *testing.T) {
	router := setupTestRouter()
	token := obtainTestToken(t, router)

	t.Run("200 OK caso ejemplo Lima", func(t *testing.T) {
		payload := `{
			"accidentLocation":"San Isidro",
			"depots":["Miraflores","Ate"],
			"graph":{
				"Miraflores":{"San Isidro":7,"Barranco":3},
				"San Isidro":{"Miraflores":7,"Lince":4},
				"Barranco":{"Miraflores":3,"Surco":5},
				"Lince":{"San Isidro":4,"Surco":6},
				"Surco":{"Barranco":5,"Lince":6,"Ate":10},
				"Ate":{"Surco":10}
			}
		}`
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(payload))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != stdhttp.StatusOK {
			t.Fatalf("esperado 200, obtenido %d: %s", rec.Code, rec.Body.String())
		}

		var resp apphttp.OptimalRouteResponseDTO
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("error decodificando respuesta: %v", err)
		}
		if resp.FromDepot != "Miraflores" || resp.To != "San Isidro" || resp.Distance != 7 || !reflect.DeepEqual(resp.Path, []string{"Miraflores", "San Isidro"}) {
			t.Fatalf("respuesta inesperada: %+v", resp)
		}
	})

	t.Run("400 distancias negativas", func(t *testing.T) {
		payload := `{"accidentLocation":"B","depots":["A"],"graph":{"A":{"B":-2},"B":{"A":2}}}`
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(payload))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != stdhttp.StatusBadRequest {
			t.Fatalf("esperado 400, obtenido %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("400 nodo inexistente", func(t *testing.T) {
		payload := `{"accidentLocation":"Callao","depots":["A"],"graph":{"A":{"B":2},"B":{"A":2}}}`
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(payload))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != stdhttp.StatusBadRequest {
			t.Fatalf("esperado 400, obtenido %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("400 JSON mal formado", func(t *testing.T) {
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(`{invalid`))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != stdhttp.StatusBadRequest {
			t.Fatalf("esperado 400, obtenido %d", rec.Code)
		}
	})

	t.Run("422 destino inalcanzable", func(t *testing.T) {
		payload := `{"accidentLocation":"C","depots":["A"],"graph":{"A":{"B":2},"B":{"A":2},"C":{}}}`
		req := httptest.NewRequest(stdhttp.MethodPost, "/v1/routes/optimal", bytes.NewBufferString(payload))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != stdhttp.StatusUnprocessableEntity {
			t.Fatalf("esperado 422, obtenido %d: %s", rec.Code, rec.Body.String())
		}
	})
}
