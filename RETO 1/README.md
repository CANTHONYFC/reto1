# Servicio Traductor de Endosos

API versionada (`/v1`) en **Node.js + TypeScript + Hapi + Joi + TypeORM + `@hapi/jwt` + Swagger** respaldada por **PostgreSQL** y frontend en **React + Vite + Nginx**, todo completamente containerizado con **Docker Compose**.

No requiere tener Node.js ni PostgreSQL instalados en la máquina ni crear archivos de configuración a mano: `docker-compose.yml` incluye valores por defecto para todas las variables y el backend ejecuta automáticamente las **migraciones de TypeORM** al iniciar (`synchronize: false`, `migrationsRun: true`).

---

## Inicio rápido (un solo comando)

Requisito único: **Docker** con **Docker Compose**.

```bash
docker compose up -d --build
```

Servicios levantados:
- **`db`**: PostgreSQL (`postgres:16.6-alpine`) en puerto `5432`, con volumen `postgres_data` y healthcheck `pg_isready`.
- **`backend`**: API Hapi (`endosos-backend:1.0.0`) en puerto `3000` (`0.0.0.0`), conectada a `DB_HOST=db` esperando `db` en estado `service_healthy`. Al arrancar aplica las 4 migraciones de TypeORM y expone **Swagger UI** en `http://localhost:3000/documentation` (con botón **Authorize**).
- **`frontend`**: React + Vite servido con Nginx (`endosos-frontend:1.0.0`) en `http://localhost:5173` (`5173:80`), compilado con `VITE_API_URL=http://localhost:3000`. Incluye login JWT (sin credenciales en su código), guía `"¿Qué puedo enviar?"` y selector de ejemplos dinámicos cargados desde `GET /v1/templates`.

---

## Credenciales de demo y pasos de prueba

Por defecto (configurables por variables de entorno `AUTH_USER` y `AUTH_PASSWORD`):
- **Usuario**: `admin`
- **Contraseña**: `Admin123!`

> El código del frontend **no contiene credenciales hardcodeadas**; se ingresan manualmente en el formulario de login.

### Probar desde el Frontend (`http://localhost:5173`)
1. Abre `http://localhost:5173` e inicia sesión con `admin` / `Admin123!`.
2. Haz clic en **"¿Qué puedo enviar?"** para consultar dinámicamente las plantillas disponibles y sus campos requeridos (`GET /v1/templates`).
3. Selecciona un ejemplo del desplegable y pulsa **"Traducir"**:
   - **Completo — Rumbo / CambioFrecuencia**: devuelve `200 OK` con la salida exacta esperada.
   - **Completo — Rumbo / CambioMoneda**, **Rumbo / CambioPlan**, **VidaFlex / CambioFrecuencia**: devuelven `200 OK` según cada plantilla.
   - **Mínimo (Error 422)**: envía solo `policyNumber`, `producto` y `tipoEndoso` y devuelve `422` listando todos los campos faltantes requeridos por la plantilla (`usuario`, `fechaSolicitud`, `fechaCliente`, `fechaEfectiva`).
   - **Error 400**: omite `policyNumber`.
   - **Error 404**: usa `producto: "NoExiste"`.

### Probar desde Swagger UI (`http://localhost:3000/documentation`)
1. Ejecuta **`POST /v1/auth/token`** con `{ "username": "admin", "password": "Admin123!" }` y copia el valor de `accessToken`.
2. Haz clic en el botón **Authorize** (arriba a la derecha), ingresa `Bearer <accessToken>` y confirma.
3. Prueba **`GET /v1/templates`**, **`POST /v1/templates`**, **`POST /v1/endorse/translate`** o su alias **`POST /endorse/translate`**.

### Probar con `curl`
```bash
# 1. Verificar healthcheck público (sin token)
curl http://localhost:3000/health

# 2. Obtener token JWT
TOKEN=$(curl -s -X POST http://localhost:3000/v1/auth/token \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"Admin123!"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.accessToken);")

# 3. Listar plantillas (GET /v1/templates)
curl http://localhost:3000/v1/templates \
  -H "Authorization: Bearer $TOKEN"

# 4. Traducir endoso (funciona igual en /v1/endorse/translate y en el alias /endorse/translate)
curl -X POST http://localhost:3000/v1/endorse/translate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "policyNumber": "08200000049",
    "idEnvio": 5984,
    "frecuencia": "Semestral",
    "tipoEndoso": "CambioFrecuencia",
    "producto": "Rumbo",
    "plan": "PlanRumbo",
    "moneda": "Nuevo Sol",
    "usuario": "interface.servicios",
    "fechaSolicitud": "2025-08-27",
    "fechaCliente": "2025-08-27",
    "fechaEfectiva": "2025-09-01"
  }'
```

---

## Comandos Docker principales

```bash
# Levantar todo construyendo imágenes
docker compose up -d --build

# Ejecutar todas las pruebas (unitarias e integración) en contenedor
docker compose --profile test run --rm --build backend-test

# Ver logs
docker compose logs -f
docker compose logs -f backend

# Detener (conservando volumen de BD)
docker compose down

# Reiniciar BD desde cero (re-ejecuta todas las migraciones)
docker compose down -v && docker compose up -d --build

# Exportar e importar imágenes offline
docker save -o endosos-images.tar endosos-backend:1.0.0 endosos-frontend:1.0.0 postgres:16.6-alpine
docker load -i endosos-images.tar
```

---

## Endpoints, versionamiento y seguridad

| Método | Ruta | Auth | Respuestas |
|---|---|---|---|
| `GET` | `/health` | Público | `200` |
| `POST` | `/v1/auth/token` | Público | `200`, `400`, `401` |
| `POST` | `/v1/endorse/translate` | JWT Bearer | `200`, `400`, `401`, `404`, `422`, `503` |
| `POST` | `/endorse/translate` (alias) | JWT Bearer | `200`, `400`, `401`, `404`, `422`, `503` |
| `GET` | `/v1/templates` | JWT Bearer | `200`, `401`, `503` |
| `POST` | `/v1/templates` | JWT Bearer | `201`, `400`, `401`, `409`, `503` |

- **JWT (`@hapi/jwt`)**: firmado con `JWT_SECRET` (HS256) y expiración (`JWT_EXPIRES_IN_SEC`, default `3600` s). Todas las rutas de negocio devuelven `401` sin token válido.
- **Validaciones de plantilla (`422`)**:
  - Si la plantilla no tiene campos dinámicos o no tiene eventos, responde `422` por configuración incompleta.
  - Si uno o más campos con `required = true` no llegan en la entrada y no tienen `default_value`, responde `422` con `missingFields` listando todos los campos faltantes.
- **Manejo central de errores de BD (`onPreResponse`)**:
  - Errores de conexión/timeout (`ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`, timeouts, códigos PostgreSQL `08xxx`, `57P01`, `57014`): `503` genérico.
  - Violación de unicidad (`23505`): `409` genérico.
  - Errores inesperados: `500` genérico.
  - El error real se registra únicamente en el log del servidor y nunca se expone en la respuesta.

---

## Migraciones de TypeORM (`synchronize: false`, `migrationsRun: true`)

1. **`1700000000001-InitialSchemaAndRumboSeed`**: crea las tablas `endorse_template`, `template_dynamic_field` y `template_event`, y carga `Rumbo + CambioFrecuencia` sin cambios.
2. **`1700000000002-AdditionalTemplatesSeed`**: agrega `Rumbo + CambioMoneda`, `Rumbo + CambioPlan` y `VidaFlex + CambioFrecuencia`.
3. **`1700000000003-AddRequiredToDynamicField`**: agrega la columna `required` (`BOOLEAN NOT NULL DEFAULT FALSE`) a `template_dynamic_field`, marcando `required = TRUE` en los campos que vienen de la entrada sin valor por defecto y `FALSE` en los que tienen `default_value`.
4. **`1700000000004-AddUniqueTemplateConstraints`**: agrega la restricción única `(template_id, etiqueta)` e índices únicos normalizados (`LOWER(TRIM(...))`) para evitar duplicados de `(producto, tipo_endoso)` y de `etiqueta` dentro de una misma plantilla.

---

## Preparación para despliegue en AWS

Variables configurables vía entorno / task definition (ECS/Fargate) o build args (S3/CloudFront):
- **`CORS_ORIGIN`**: acepta uno o múltiples orígenes separados por coma (ej. `https://app.ejemplo.com,http://localhost:5173`).
- **`VITE_API_URL`**: build arg del frontend para apuntar al ALB / API Gateway de destino.
- **`GET /health`**: endpoint público listo para health checks de AWS ALB / ECS Target Groups.
- **`JWT_SECRET`**, **`JWT_EXPIRES_IN_SEC`**, **`AUTH_USER`**, **`AUTH_PASSWORD`**: inyectables desde AWS Secrets Manager / Parameter Store.
- **`DB_CONNECT_TIMEOUT_MS`** y **`DB_STATEMENT_TIMEOUT_MS`**: timeouts configurables en el `DataSource` (por defecto `5000` ms).

---

## Arquitectura y capas (`backend/src`)

- **`config`**: variables de entorno (`env.ts`), `DataSource` TypeORM (`database.ts`) y manejador central de errores (`error-handler.ts`).
- **`constants`**: mensajes centralizados (`messages.ts`) y documentación Swagger (`swagger.ts`).
- **`migrations`**: migraciones versionadas de TypeORM.
- **`models`**: entidades TypeORM (`EndorseTemplate`, `TemplateDynamicField`, `TemplateEvent`).
- **`entities`**: tipo de dominio puro sin decoradores de ORM (`template.domain.ts`: `Template`, `TemplateField`, `TemplateEventItem`) y DTOs de entrada/salida (`auth.dto.ts`, `endorse.dto.ts`, `template.dto.ts`).
- **`repositories`**: consultas/transacciones TypeORM (`endorse-template.repository.ts`), conversión de modelos TypeORM al dominio `Template`, e interfaces segregadas (`ITemplateFinder` e `ITemplateManager`).
- **`mappers`**: transformación pura trabajando únicamente sobre el dominio `Template` (`endorse.mapper.ts`, `template.mapper.ts`).
- **`services`**: lógica de negocio desacoplada del ORM (`auth.service.ts`, `endorse.service.ts`, `template.service.ts`).
- **`controllers`**: adaptación HTTP (`auth.controller.ts`, `endorse.controller.ts`, `template.controller.ts`).
- **`routes`**: rutas versionadas `/v1` + alias, validación Joi y helpers (`validation.helpers.ts`, `auth.routes.ts`, `endorse.routes.ts`, `template.routes.ts`).

> **¿Por qué no existen las capas `integration` ni `publisher`?** Porque el servicio no consume APIs externas ni publica mensajes en brokers (Kafka, RabbitMQ, SQS, etc.).

---

## Principios SOLID aplicados (ejemplos reales)

- **S — Single Responsibility Principle (SRP)**:
  - `EndorseMapper` (`backend/src/mappers/endorse.mapper.ts`) únicamente transforma `EndorseTranslateInputDto` + `Template` al JSON del core.
  - `EndorseService` (`backend/src/services/endorse.service.ts`) únicamente orquesta la búsqueda y las reglas de negocio (`404` si no existe, `422` si faltan campos requeridos o la plantilla está incompleta).
  - `EndorseTemplateRepository` (`backend/src/repositories/endorse-template.repository.ts`) concentra exclusivamente las consultas/transacciones TypeORM y la traducción de modelos de BD (`models/`) al tipo de dominio `Template`.
  - `error-handler.ts` (`backend/src/config/error-handler.ts`) centraliza únicamente la clasificación y respuesta segura de errores de infraestructura (`503`, `409`, `500`).
- **O — Open/Closed Principle (OCP)**:
  - Soportar un nuevo producto o tipo de endoso (por ejemplo `Rumbo/CambioMoneda`, `Rumbo/CambioPlan`, `VidaFlex/CambioFrecuencia` o cualquier plantilla creada vía `POST /v1/templates`) se logra insertando datos en la base de datos sin modificar el código de `EndorseService` ni `EndorseMapper`.
- **L — Liskov Substitution Principle (LSP)**:
  - `InMemoryTemplateRepository` (`backend/test/in-memory-template.repository.ts`) implementa `ITemplateManager` y puede sustituir a `EndorseTemplateRepository` en `createServer(...)` respetando exactamente el mismo contrato: devuelve `null` cuando no existe la plantilla, devuelve campos y eventos ordenados por `orden ASC` / `orderEvent ASC`, y lanza un error con código `23505` ante duplicado `(producto, tipoEndoso)`.
- **I — Interface Segregation Principle (ISP)**:
  - Las operaciones del repositorio están separadas según quién las consume:
    - `ITemplateFinder` expone solo `findByProductoAndTipoEndoso(...)` y es la única dependencia de `EndorseService`.
    - `ITemplateManager` extiende `ITemplateFinder` agregando `findAll()` y `createWithDetails(...)` únicamente para `TemplateService`.
  - De este modo, `EndorseService` (y sus pruebas unitarias en `test/endorse.service.test.ts`) no conoce ni mockea métodos de listado o creación.
- **D — Dependency Inversion Principle (DIP)**:
  - Los servicios (`EndorseService`, `TemplateService`) y mappers (`EndorseMapper`, `TemplateMapper`) dependen del tipo de dominio puro `Template` (`backend/src/entities/template.domain.ts`) y de las abstracciones `ITemplateFinder` / `ITemplateManager`, nunca de TypeORM ni de los modelos con decoradores en `backend/src/models/`.
  - `server.ts` inyecta la implementación concreta (`EndorseTemplateRepository` en producción o `InMemoryTemplateRepository` en pruebas).
