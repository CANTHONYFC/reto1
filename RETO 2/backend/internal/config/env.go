package config

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// AuthConfig almacena la configuración de autenticación JWT cargada desde variables de entorno.
type AuthConfig struct {
	JWTSecret       string
	JWTExpiresInSec int
	User            string
	Password        string
}

// Config agrupa toda la configuración de ejecución del servidor HTTP.
type Config struct {
	Port        int
	Host        string
	CORSOrigins []string
	Auth        AuthConfig
}

// Load carga variables de entorno opcionales desde archivos .env (sin sobrescribir las ya definidas
// en el proceso) y construye la configuración tipada del servicio.
func Load() (Config, error) {
	loadDotEnvIfExists(".env")
	loadDotEnvIfExists(filepath.Join("..", ".env"))

	port, err := parseIntEnv("PORT", 8081)
	if err != nil {
		return Config{}, err
	}

	expiresInSec, err := parseIntEnv("JWT_EXPIRES_IN_SEC", 3600)
	if err != nil {
		return Config{}, err
	}
	if expiresInSec <= 0 {
		return Config{}, fmt.Errorf("JWT_EXPIRES_IN_SEC debe ser mayor a 0")
	}

	host := getEnvOrDefault("HOST", "0.0.0.0")
	rawCORS := getEnvOrDefault("CORS_ORIGIN", "http://localhost:8080,http://localhost:5174")
	corsOrigins := splitAndTrim(rawCORS)
	if len(corsOrigins) == 0 {
		corsOrigins = []string{"http://localhost:8080"}
	}

	cfg := Config{
		Port:        port,
		Host:        host,
		CORSOrigins: corsOrigins,
		Auth: AuthConfig{
			JWTSecret:       os.Getenv("JWT_SECRET"),
			JWTExpiresInSec: expiresInSec,
			User:            os.Getenv("AUTH_USER"),
			Password:        os.Getenv("AUTH_PASSWORD"),
		},
	}

	if strings.TrimSpace(cfg.Auth.JWTSecret) == "" {
		return Config{}, fmt.Errorf("la variable de entorno JWT_SECRET es obligatoria")
	}
	if strings.TrimSpace(cfg.Auth.User) == "" || strings.TrimSpace(cfg.Auth.Password) == "" {
		return Config{}, fmt.Errorf("las variables de entorno AUTH_USER y AUTH_PASSWORD son obligatorias")
	}

	return cfg, nil
}

func getEnvOrDefault(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func parseIntEnv(key string, fallback int) (int, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback, nil
	}
	parsed, err := strconv.Atoi(raw)
	if err != nil {
		return 0, fmt.Errorf("la variable de entorno %s debe ser un número entero válido: %w", key, err)
	}
	return parsed, nil
}

func splitAndTrim(raw string) []string {
	parts := strings.Split(raw, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}

// loadDotEnvIfExists lee pares KEY=VALUE simples para desarrollo local sin requerir librerías externas.
func loadDotEnvIfExists(path string) {
	file, err := os.Open(path)
	if err != nil {
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		idx := strings.IndexByte(line, '=')
		if idx <= 0 {
			continue
		}

		key := strings.TrimSpace(line[:idx])
		val := strings.TrimSpace(line[idx+1:])
		val = strings.Trim(val, `"'`)

		if key != "" && os.Getenv(key) == "" {
			_ = os.Setenv(key, val)
		}
	}
}
