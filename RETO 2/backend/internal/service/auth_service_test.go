package service_test

import (
	"errors"
	"testing"

	"rutas-optimas/internal/domain"
	"rutas-optimas/internal/service"
)

type stubTokenGenerator struct {
	token     string
	expiresIn int
	err       error
}

func (s *stubTokenGenerator) Generate(_ string) (string, int, error) {
	return s.token, s.expiresIn, s.err
}

func TestAuthService_LoginExitoso(t *testing.T) {
	gen := &stubTokenGenerator{token: "signed.jwt.token", expiresIn: 3600}
	svc := service.NewAuthService("admin", "Admin123!", gen)

	authToken, err := svc.Login("admin", "Admin123!")
	if err != nil {
		t.Fatalf("no se esperaba error: %v", err)
	}
	if authToken.AccessToken != "signed.jwt.token" || authToken.TokenType != "Bearer" || authToken.ExpiresIn != 3600 {
		t.Fatalf("token inesperado: %+v", authToken)
	}
}

func TestAuthService_CredencialesInvalidas(t *testing.T) {
	gen := &stubTokenGenerator{token: "unused", expiresIn: 3600}
	svc := service.NewAuthService("admin", "Admin123!", gen)

	_, err := svc.Login("admin", "wrong-pass")
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("se esperaba ErrInvalidCredentials, se obtuvo: %v", err)
	}
}

func TestAuthService_CamposVacios(t *testing.T) {
	gen := &stubTokenGenerator{}
	svc := service.NewAuthService("admin", "Admin123!", gen)

	_, err := svc.Login("", "Admin123!")
	if !errors.Is(err, domain.ErrInvalidInput) {
		t.Fatalf("se esperaba ErrInvalidInput, se obtuvo: %v", err)
	}
}
