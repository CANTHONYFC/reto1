# Stage 1: Compilación y entorno de pruebas en Go
FROM golang:1.23.6-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY cmd ./cmd
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/rutas-backend ./cmd/server

# Stage 2: Etapa dedicada para ejecutar pruebas unitarias e integración en contenedor
FROM builder AS test
CMD ["go", "test", "-v", "-cover", "./..."]

# Stage 3: Imagen final liviana con usuario no root
FROM alpine:3.21 AS production
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

COPY --from=builder --chown=appuser:appgroup /out/rutas-backend /app/rutas-backend

USER appuser

EXPOSE 8081

CMD ["/app/rutas-backend"]
