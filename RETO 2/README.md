# Servicio Rutas Óptimas (`rutas-optimas`)

API versionada (`/v1`) en **Go (`net/http` + `container/heap` + `golang-jwt/jwt/v5` + Swagger UI)** con **Clean Architecture** y frontend en **React + TypeScript + Vite + Nginx**, completamente containerizada con **Docker Compose** y sin base de datos.

Calcula la ruta más corta entre la base de grúas más cercana y el distrito del accidente en Lima (o cualquier grafo ponderado no negativo) aplicando **Dijkstra multiorigen con cola de prioridad (`container/heap`)** y desempate determinístico por orden de lista de bases.

> **Compatibilidad con EC2 compartido:** no utiliza los puertos `80`, `3000` ni `5432` (reservados para otros servicios en la misma instancia). Expone el frontend en **`8080`** y el backend en **`8081`**.

---

## Inicio rápido (un solo comando)

Requisito único: **Docker** con **Docker Compose**.

```bash
docker compose up -d --build
```

Servicios levantados (`name: rutas-optimas`):
- **`rutas-backend`**: API Go (`rutas-backend:1.0.0`) en puerto **`8081`** (`8081:8081`), con healthcheck `GET /health` y **Swagger UI** en `http://localhost:8081/documentation/` (con botón **Authorize**).
- **`rutas-frontend`**: React + Vite servido con Nginx (`rutas-frontend:1.0.0`) en **`http://localhost:8080`** (`8080:80`). Nginx reenvía `/v1` (y `/documentation`, `/health`) hacia `http://rutas-backend:8081`, evitando problemas de CORS y permitiendo desplegar en EC2 sin recompilar el frontend.

---

## Credenciales de demo y pasos de prueba

Por defecto en `docker-compose.yml` (configurables en `.env` mediante `AUTH_USER`, `AUTH_PASSWORD` y `JWT_SECRET`):
- **Usuario**: `admin`
- **Contraseña**: `Admin123!`

> El código del frontend **no contiene credenciales hardcodeadas**; se ingresan manualmente en el formulario de inicio de sesión.

### Probar desde el Frontend (`http://localhost:8080`)
1. Abre `http://localhost:8080` e inicia sesión con `admin` / `Admin123!`.
2. Selecciona un escenario en **Ejemplo rápido** (o edita libremente el JSON del grafo) y pulsa **"CALCULAR"**:
   - **Ejemplo Lima — Miraflores / Ate → San Isidro (200 OK)**: devuelve `fromDepot: "Miraflores"`, `path: ["Miraflores", "San Isidro"]`, `distance: 7`.
   - **Empate de distancia (200 OK)**: valida que ante igual distancia mínima gana la primera base en `depots`.
   - **Accidente en una base (200 OK)**: devuelve `distance: 0` y `path: ["Ate"]`.
   - **Error 422 — Destino inalcanzable**: ninguna base llega al accidente.
   - **Error 400 — Distancia negativa**: el grafo contiene una arista con peso `< 0`.
   - **Error 400 — Nodo inexistente**: `accidentLocation` o alguna base no existe en `graph`.

### Probar desde Swagger UI (`http://localhost:8081/documentation/` o `http://localhost:8080/documentation/`)
1. Ejecuta **`POST /v1/auth/login`** con `{ "username": "admin", "password": "Admin123!" }` y copia el valor de `accessToken`.
2. Haz clic en el botón **Authorize** (arriba a la derecha), pega el `accessToken` y confirma.
3. Prueba **`POST /v1/routes/optimal`** con el ejemplo de Lima precargado en la especificación OpenAPI.

### Probar con `curl`
```bash
# 1. Verificar healthcheck público (sin token)
curl http://localhost:8081/health

# 2. Obtener token JWT
TOKEN=$(curl -s -X POST http://localhost:8080/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"Admin123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')

# 3. Calcular ruta óptima (vía proxy Nginx en 8080 o directo al backend en 8081)
curl -X POST http://localhost:8080/v1/routes/optimal \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "accidentLocation": "San Isidro",
    "depots": ["Miraflores", "Ate"],
    "graph": {
      "Miraflores": { "San Isidro": 7, "Barranco": 3 },
      "San Isidro": { "Miraflores": 7, "Lince": 4 },
      "Barranco": { "Miraflores": 3, "Surco": 5 },
      "Lince": { "San Isidro": 4, "Surco": 6 },
      "Surco": { "Barranco": 5, "Lince": 6, "Ate": 10 },
      "Ate": { "Surco": 10 }
    }
  }'
```

Respuesta esperada (`200 OK`):
```json
{
  "fromDepot": "Miraflores",
  "to": "San Isidro",
  "path": ["Miraflores", "San Isidro"],
  "distance": 7
}
```

---

## Ejecución local (sin Docker)

Requisitos: **Go 1.23+** y **Node.js 20+**.

1. Crea el archivo `.env` a partir de la plantilla:
   ```bash
   cp .env.example .env
   ```
   Edita `JWT_SECRET`, `AUTH_USER` y `AUTH_PASSWORD` con valores válidos.

2. Levanta el backend Go en el puerto `8081`:
   ```bash
   cd backend
   go run ./cmd/server
   ```

3. Ejecuta las pruebas unitarias y de integración en Go:
   ```bash
   cd backend
   go test -v -cover ./...
   ```

4. En otra terminal, levanta el frontend React + Vite (puerto `5174`, con proxy integrado hacia `http://localhost:8081`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## Comandos Docker principales

```bash
# Levantar contenedores construyendo imágenes multi-stage
docker compose up -d --build

# Ejecutar todas las pruebas Go (unitarias e integración) en contenedor
docker compose --profile test run --rm --build backend-test

# Ver estado y logs
docker compose ps
docker compose logs -f
docker compose logs -f rutas-backend

# Detener y eliminar contenedores
docker compose down
```

---

## Despliegue en EC2 Ubuntu (coexistiendo con otro proyecto en puertos 80, 3000 y 5432)

### 1. Security Group en AWS EC2
Asegúrate de habilitar las siguientes reglas de entrada (**Inbound Rules**):
- **TCP `8080`**: acceso web al frontend React + proxy Nginx (`/v1`, `/documentation`, `/health`).
- **TCP `8081`** *(opcional)*: acceso directo a la API Go y Swagger UI si se desea exponer sin pasar por Nginx.

> Los puertos `80`, `3000` y `5432` no se tocan ni se publican.

### 2. Instalar Docker y Docker Compose v2 (si aún no están instalados)
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
newgrp docker
```

### 3. Configurar variables de entorno y desplegar
```bash
git clone <URL_DEL_REPOSITORIO> rutas-optimas
cd rutas-optimas

cp .env.example .env
nano .env
```

Configura en `.env` valores seguros para producción:
```env
PORT=8081
BACKEND_PORT=8081
FRONTEND_PORT=8080
HOST=0.0.0.0
CORS_ORIGIN=http://<IP_PUBLICA_EC2>:8080
JWT_SECRET=<clave-aleatoria-segura-min-32-caracteres>
JWT_EXPIRES_IN_SEC=3600
AUTH_USER=admin
AUTH_PASSWORD=<clave-segura-produccion>
VITE_API_URL=
```

Levanta el proyecto y verifica:
```bash
docker compose up -d --build
docker compose --profile test run --rm backend-test
curl http://localhost:8081/health
curl http://localhost:8080/health
```

Accesos en EC2:
- **Frontend**: `http://<IP_PUBLICA_EC2>:8080`
- **Swagger UI (vía Nginx)**: `http://<IP_PUBLICA_EC2>:8080/documentation/`
- **API directa (si 8081 está abierto)**: `http://<IP_PUBLICA_EC2>:8081/documentation/`

---

## Endpoints, versionamiento y manejo de errores

| Método | Ruta | Auth | Respuestas |
|---|---|---|---|
| `GET` | `/health` | Público | `200` |
| `GET` | `/documentation/` | Público | `200` (Swagger UI + botón Authorize) |
| `POST` | `/v1/auth/login` | Público | `200`, `400`, `401` |
| `POST` | `/v1/routes/optimal` | JWT Bearer | `200`, `400`, `401`, `422`, `500` |

- **JWT (`HS256`)**: firmado con `JWT_SECRET` y expiración `JWT_EXPIRES_IN_SEC` (por defecto `3600` s). Las credenciales se verifican con comparación en tiempo constante (`crypto/subtle.ConstantTimeCompare`).
- **Contrato uniforme de errores**:
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": "Descripción legible del problema",
    "details": ["detalle opcional"]
  }
  ```
- **Reglas HTTP de dominio**:
  - `400 Bad Request`: JSON mal formado, campos vacíos, distancias negativas o no finitas, nodos (`accidentLocation` o algún `depot`) inexistentes en `graph`.
  - `401 Unauthorized`: credenciales inválidas o token JWT ausente/inválido/expirado.
  - `422 Unprocessable Entity`: entrada válida pero ninguna base en `depots` puede alcanzar `accidentLocation`.
  - `500 Internal Server Error`: error inesperado o panic capturado por `RecoveryMiddleware` (el detalle real solo se registra en logs del servidor).

---

## Arquitectura Clean Architecture (`backend/`)

```text
backend/
├── cmd/server/main.go             # Composition Root: carga config e inyecta dependencias
└── internal/
    ├── config/env.go              # Lectura de variables de entorno y archivo .env
    ├── domain/
    │   ├── errors.go              # Errores semánticos de dominio (sin dependencias externas)
    │   ├── graph.go               # Entidades puras (Graph, RouteRequest, RouteResult) y validación
    │   └── dijkstra.go            # Dijkstra multiorigen con container/heap y desempate por lista
    ├── service/
    │   ├── route_service.go       # Caso de uso de ruta óptima (depende de interfaz PathFinder)
    │   └── auth_service.go        # Caso de uso de login (depende de interfaz TokenGenerator)
    └── http/
        ├── dto.go                 # DTOs de entrada/salida JSON
        ├── mapper.go              # Mapeo puro entre DTOs HTTP y dominio
        ├── error_response.go      # Respuestas JSON uniformes y decodificación segura
        ├── jwt_provider.go        # Firma y validación HS256 (TokenGenerator + TokenValidator)
        ├── middleware.go          # JWTAuthMiddleware, CORSMiddleware y RecoveryMiddleware
        ├── route_handler.go       # Handler POST /v1/routes/optimal
        ├── auth_handler.go        # Handler POST /v1/auth/login
        ├── swagger.go             # Swagger UI + OpenAPI embebido (go:embed)
        ├── openapi.json           # Especificación OpenAPI 3.0.3 con Bearer Authorize
        └── router.go              # Registro de rutas /v1, /health y /documentation
```

> **¿Por qué no existen repositorios ni base de datos?** Porque el cálculo de rutas óptimas es puramente computacional sobre el grafo recibido en cada petición y el servicio no requiere persistencia. Se mantienen únicamente las capas necesarias sin abstracciones vacías.

---

## Principios SOLID aplicados

- **S — Single Responsibility Principle (SRP)**:
  - `internal/domain/dijkstra.go` implementa exclusivamente Dijkstra multiorigen con `container/heap`, sin conocer HTTP, JSON ni distritos fijos.
  - `internal/http/mapper.go` únicamente transforma DTOs HTTP ↔ modelos de dominio.
  - `internal/http/middleware.go` concentra únicamente políticas transversales (JWT, CORS y recuperación de pánicos).
- **O — Open/Closed Principle (OCP)**:
  - El algoritmo opera sobre cualquier grafo ponderado genérico (`map[string]map[string]float64`), sin distritos ni topologías fijas. Además, `RouteService` depende de la interfaz `PathFinder`, permitiendo incorporar otro algoritmo (p. ej. A* o Bellman-Ford) sin modificar el caso de uso ni el handler.
- **L — Liskov Substitution Principle (LSP)**:
  - Cualquier implementación de `PathFinder`, `TokenGenerator`, `TokenValidator`, `OptimalRouteCalculator` o `Authenticator` (incluidos los stubs en `service/*_test.go`) sustituye a la implementación de producción respetando el mismo contrato.
- **I — Interface Segregation Principle (ISP)**:
  - Interfaces pequeñas definidas en el consumidor: `service.PathFinder` (1 método), `service.TokenGenerator` (1 método), `http.TokenValidator` (1 método), `http.OptimalRouteCalculator` (1 método), `http.Authenticator` (1 método). `AuthService` solo ve `Generate(...)`, mientras que `JWTAuthMiddleware` solo ve `Validate(...)`.
- **D — Dependency Inversion Principle (DIP)**:
  - Todas las dependencias apuntan hacia `domain`. `cmd/server/main.go` ensambla e inyecta las implementaciones concretas (`DijkstraFinder`, `JWTProvider`, `RouteService`, `AuthService`) en los consumidores de alto nivel.
