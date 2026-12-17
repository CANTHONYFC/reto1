package http

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// JWTProvider genera y valida tokens JWT HS256.
// Satisface interfaces pequeñas segregadas (service.TokenGenerator y http.TokenValidator).
type JWTProvider struct {
	secret       []byte
	expiresInSec int
	now          func() time.Time
}

type customClaims struct {
	User string `json:"user"`
	jwt.RegisteredClaims
}

// NewJWTProvider crea un proveedor JWT firmado con HMAC-SHA256.
func NewJWTProvider(secret string, expiresInSec int) *JWTProvider {
	return &JWTProvider{
		secret:       []byte(secret),
		expiresInSec: expiresInSec,
		now:          time.Now,
	}
}

// Generate firma un nuevo token JWT con expiración configurada.
func (p *JWTProvider) Generate(username string) (string, int, error) {
	now := p.now()
	claims := customClaims{
		User: username,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   username,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(time.Duration(p.expiresInSec) * time.Second)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(p.secret)
	if err != nil {
		return "", 0, fmt.Errorf("error firmando token JWT: %w", err)
	}

	return signed, p.expiresInSec, nil
}

// Validate verifica firma, algoritmo HS256 y expiración de un token JWT.
func (p *JWTProvider) Validate(tokenString string) (string, error) {
	claims := &customClaims{}
	parsed, err := jwt.ParseWithClaims(
		tokenString,
		claims,
		func(t *jwt.Token) (any, error) {
			if t.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, fmt.Errorf("algoritmo JWT inesperado: %v", t.Header["alg"])
			}
			return p.secret, nil
		},
		jwt.WithTimeFunc(p.now),
		jwt.WithLeeway(15*time.Second),
	)
	if err != nil || !parsed.Valid {
		return "", errors.New("token JWT inválido o expirado")
	}
	if claims.User == "" {
		return "", errors.New("token JWT sin identidad de usuario")
	}
	return claims.User, nil
}
