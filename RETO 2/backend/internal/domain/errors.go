package domain

import (
	"errors"
	"fmt"
)

var (
	// ErrInvalidInput indica que la entrada no cumple las reglas estructurales mínimas.
	ErrInvalidInput = errors.New("entrada inválida")
	// ErrNegativeDistance indica que el grafo contiene al menos una arista con peso negativo o no finito.
	ErrNegativeDistance = errors.New("el grafo contiene distancias negativas o inválidas")
	// ErrNodeNotFound indica que el accidente o alguna base no existe en el grafo.
	ErrNodeNotFound = errors.New("nodo inexistente en el grafo")
	// ErrUnreachable indica que ninguna base de grúas puede alcanzar el punto del accidente.
	ErrUnreachable = errors.New("ninguna base de grúas puede alcanzar la ubicación del accidente")
	// ErrInvalidCredentials indica credenciales incorrectas durante el inicio de sesión.
	ErrInvalidCredentials = errors.New("credenciales inválidas")
)

// ValidationError agrupa un error semántico de dominio junto con detalles legibles para el cliente.
type ValidationError struct {
	Cause   error
	Message string
	Details []string
}

func (e *ValidationError) Error() string {
	if e.Message != "" {
		return e.Message
	}
	if e.Cause != nil {
		return e.Cause.Error()
	}
	return ErrInvalidInput.Error()
}

func (e *ValidationError) Unwrap() error {
	return e.Cause
}

// NewValidationError crea un error de validación de dominio conservando la causa raíz para errors.Is.
func NewValidationError(cause error, message string, details ...string) *ValidationError {
	return &ValidationError{
		Cause:   cause,
		Message: message,
		Details: details,
	}
}

// UnreachableError representa que el destino existe en el grafo pero es inalcanzable desde todas las bases.
type UnreachableError struct {
	Target string
	Depots []string
}

func (e *UnreachableError) Error() string {
	return fmt.Sprintf(
		"Ninguna de las bases (%d) puede alcanzar el nodo destino %q.",
		len(e.Depots),
		e.Target,
	)
}

func (e *UnreachableError) Unwrap() error {
	return ErrUnreachable
}
