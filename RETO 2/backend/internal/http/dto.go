package http

// OptimalRouteRequestDTO representa el cuerpo JSON de entrada de POST /v1/routes/optimal.
type OptimalRouteRequestDTO struct {
	AccidentLocation string                        `json:"accidentLocation"`
	Depots           []string                      `json:"depots"`
	Graph            map[string]map[string]float64 `json:"graph"`
}

// OptimalRouteResponseDTO representa la respuesta JSON de POST /v1/routes/optimal.
type OptimalRouteResponseDTO struct {
	FromDepot string   `json:"fromDepot"`
	To        string   `json:"to"`
	Path      []string `json:"path"`
	Distance  float64  `json:"distance"`
}

// LoginRequestDTO representa el cuerpo JSON de entrada de POST /v1/auth/login.
type LoginRequestDTO struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// LoginResponseDTO representa la respuesta JSON de POST /v1/auth/login.
type LoginResponseDTO struct {
	AccessToken string `json:"accessToken"`
	TokenType   string `json:"tokenType"`
	ExpiresIn   int    `json:"expiresIn"`
}

// HealthResponseDTO representa la respuesta JSON de GET /health.
type HealthResponseDTO struct {
	Status string `json:"status"`
}

// ErrorResponseDTO mantiene el mismo contrato de errores estructurados que el proyecto de referencia.
type ErrorResponseDTO struct {
	StatusCode int      `json:"statusCode"`
	Error      string   `json:"error"`
	Message    string   `json:"message"`
	Details    []string `json:"details,omitempty"`
}
