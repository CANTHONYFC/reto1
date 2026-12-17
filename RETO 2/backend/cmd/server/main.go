package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	nethttp "net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"rutas-optimas/internal/config"
	"rutas-optimas/internal/domain"
	apphttp "rutas-optimas/internal/http"
	"rutas-optimas/internal/service"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Error cargando configuración: %v", err)
	}

	// Composition Root: inyección de dependencias apuntando hacia domain mediante interfaces pequeñas.
	pathFinder := domain.NewDijkstraFinder()
	routeService := service.NewRouteService(pathFinder)

	jwtProvider := apphttp.NewJWTProvider(cfg.Auth.JWTSecret, cfg.Auth.JWTExpiresInSec)
	authService := service.NewAuthService(cfg.Auth.User, cfg.Auth.Password, jwtProvider)

	routeHandler := apphttp.NewRouteHandler(routeService)
	authHandler := apphttp.NewAuthHandler(authService)

	router := apphttp.NewRouter(apphttp.RouterOptions{
		AuthHandler:    authHandler,
		RouteHandler:   routeHandler,
		TokenValidator: jwtProvider,
		CORSOrigins:    cfg.CORSOrigins,
	})

	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	server := &nethttp.Server{
		Addr:              addr,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Printf("Servidor rutas-optimas escuchando en http://%s (Swagger UI: /documentation/)", addr)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, nethttp.ErrServerClosed) {
			log.Fatalf("Error iniciando servidor HTTP: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	log.Println("Deteniendo servidor HTTP ordenadamente...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		log.Printf("Error durante apagado ordenado: %v", err)
	}
}
