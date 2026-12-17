package service

import (
	"crypto/subtle"
	"strings"

	"rutas-optimas/internal/domain"
)

// TokenGenerator abstrae la emisión de tokens de acceso (DIP / ISP).
type TokenGenerator interface {
	Generate(username string) (token string, expiresIn int, err error)
}

// AuthToken representa el resultado de una autenticación exitosa.
type AuthToken struct {
	AccessToken string
	TokenType   string
	ExpiresIn   int
}

// AuthService implementa el caso de uso de autenticación y emisión de tokens JWT.
type AuthService struct {
	expectedUser     string
	expectedPassword string
	tokenGenerator   TokenGenerator
}

// NewAuthService crea el servicio de autenticación con credenciales configuradas e interfaz de firma JWT.
func NewAuthService(expectedUser, expectedPassword string, tokenGenerator TokenGenerator) *AuthService {
	return &AuthService{
		expectedUser:     expectedUser,
		expectedPassword: expectedPassword,
		tokenGenerator:   tokenGenerator,
	}
}

// Login valida las credenciales en tiempo constante y emite un token JWT Bearer.
func (s *AuthService) Login(username, password string) (AuthToken, error) {
	if strings.TrimSpace(username) == "" || strings.TrimSpace(password) == "" {
		return AuthToken{}, domain.NewValidationError(
			domain.ErrInvalidInput,
			`Los campos "username" y "password" son obligatorios.`,
		)
	}

	validUser := subtle.ConstantTimeCompare([]byte(username), []byte(s.expectedUser)) == 1
	validPass := subtle.ConstantTimeCompare([]byte(password), []byte(s.expectedPassword)) == 1

	if !validUser || !validPass {
		return AuthToken{}, domain.ErrInvalidCredentials
	}

	token, expiresIn, err := s.tokenGenerator.Generate(username)
	if err != nil {
		return AuthToken{}, err
	}

	return AuthToken{
		AccessToken: token,
		TokenType:   "Bearer",
		ExpiresIn:   expiresIn,
	}, nil
}
