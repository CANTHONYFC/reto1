package http

import (
	"encoding/json"
	"errors"
	"io"
	stdhttp "net/http"
)

const (
	errTitleBadRequest          = "Bad Request"
	errTitleUnauthorized        = "Unauthorized"
	errTitleUnprocessableEntity = "Unprocessable Entity"
	errTitleInternalServer      = "Internal Server Error"
)

func writeJSON(w stdhttp.ResponseWriter, statusCode int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w stdhttp.ResponseWriter, statusCode int, errTitle, message string, details ...string) {
	resp := ErrorResponseDTO{
		StatusCode: statusCode,
		Error:      errTitle,
		Message:    message,
	}
	if len(details) > 0 {
		resp.Details = details
	}
	writeJSON(w, statusCode, resp)
}

// decodeJSONBody decodifica un cuerpo JSON único con límite de tamaño y rechaza payloads mal formados.
func decodeJSONBody(w stdhttp.ResponseWriter, r *stdhttp.Request, dst any) error {
	const maxBodyBytes = 2 << 20 // 2 MiB
	r.Body = stdhttp.MaxBytesReader(w, r.Body, maxBodyBytes)

	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		if errors.Is(err, io.EOF) {
			return errors.New("el cuerpo de la petición no puede estar vacío")
		}
		return errors.New("el cuerpo de la petición debe ser un JSON válido con tipos correctos")
	}

	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("el cuerpo de la petición debe contener un único objeto JSON")
	}

	return nil
}
