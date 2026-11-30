# LogiRed — Grupo 13

Sistema de gestión de envíos urbanos: API Spring Boot (pedidos, catálogo, inventario, ruteo SOA, SOAP legado, mensajería JMS, gateway de IA). El frontend React está en su propio repo: [loladiaz1/FRONT-DA2-TPO](https://github.com/loladiaz1/FRONT-DA2-TPO); `docker compose` lo descarga y lo construye solo.

## Levantar todo con un solo comando

Requisitos: Git, Docker con Docker Compose v2 y acceso a GitHub (para bajar el frontend). Nada más: Java, Node y la base corren dentro de los contenedores.

```bash
git clone --branch v1.0-testing https://github.com/facundotisch/DA2-TPO.git
cd DA2-TPO
cp .env.example .env      # completar las contraseñas (el .env no se versiona)
docker compose up --build
```

La primera vez tarda unos minutos en descargar imágenes y compilar (en el CI, de cero, el sistema queda sano en menos de 2 minutos). Está listo cuando `docker compose ps` muestra todos los servicios `healthy` y http://localhost:3000 abre el login.

El frontend se construye desde el tag `v1.0-testing` de su repo, así que el sistema que se levanta es siempre el de la entrega aunque después haya commits nuevos.

| Servicio | URL |
|---|---|
| Frontend web | http://localhost:3000 |
| API REST | http://localhost:8080 (contrato: http://localhost:8080/openapi.yaml) |
| SOAP legado | http://localhost:8080/ws/legacy-ruteo (WSDL: `/ws/legacy-ruteo.wsdl`) |
| Consola ActiveMQ (DLQ) | http://localhost:8161 |
| Mock del sistema de ruteo | http://localhost:8089 |

Usuarios iniciales: `admin` y `operador`, con las contraseñas de `LOGIRED_ADMIN_PASSWORD` y `LOGIRED_OPERADOR_PASSWORD` del `.env`. Desde la pantalla de registro se pueden crear más operadores.

Un operador ve y modifica solo los pedidos que creó; el administrador ve todos y es el único que puede eliminar.

## Demo del flujo principal

1. Entrar a http://localhost:3000 con `operador` y crear un pedido (cliente, dirección de las sugerencias, un producto).
2. En el detalle: **Asignar** → **Poner en ruta** → **Marcar entregado**. Una transición inválida muestra el 409 del backend.
3. Resiliencia del broker: `docker compose stop activemq`, crear un pedido (se guarda y el evento queda pendiente en el outbox), `docker compose start activemq` y verificar que el evento se procesa al volver el broker (logs de `app` o consola en http://localhost:8161).

## Pruebas

| Qué | Cómo | Dónde corre |
|---|---|---|
| Unitarias e integración (PostgreSQL y ActiveMQ reales en contenedor), cobertura JaCoCo | `./build.sh` | CI `Backend CI` |
| Lint y build del frontend | `npm ci && npm run lint && npm run build` en el repo del front | CI del repo del front |
| API: éxito y error por endpoint (Newman) | `tests/api/logired.postman_collection.json` | CI `Pruebas de sistema` |
| E2E de punta a punta + accesibilidad axe (Playwright) | `cd tests/e2e && npm ci && npx playwright test` | CI `Pruebas de sistema` |
| Contrato OpenAPI (Schemathesis) y WSDL | ver `.github/workflows/system-tests.yml` | CI `Pruebas de sistema` |
| OWASP ZAP baseline, Trivy, gitleaks, Lighthouse | — | CI |
| Carga: 50 usuarios, 5 min, p95 < 500 ms (k6) | `k6 run -e BASE_URL=http://localhost:8080 -e OPERADOR_PASS=... tests/carga/k6-endpoints-criticos.js` | CI manual (input `carga`) |
| Mutation testing (PIT) | `cd backend && ./mvnw -Pmutation test-compile org.pitest:pitest-maven:mutationCoverage` | CI `Backend CI` |
| Tests inestables (suite 3 veces) | Run workflow `Backend CI` (job `estabilidad`) | CI manual |

Las pruebas E2E y de API necesitan el sistema levantado (`docker compose up`) y las variables `E2E_OPERADOR_PASS` / `E2E_ADMIN_PASS` (Playwright) o `--env-var operadorPass=... --env-var adminPass=...` (Newman).

Para levantar el sistema con otra versión del front: `FRONT_REPO=../FRONT-DA2-TPO docker compose up --build` (copia local) o `FRONT_REPO=https://github.com/loladiaz1/FRONT-DA2-TPO.git#main docker compose up --build` (último `main`).

`./build.sh` levanta su propia base y su propio broker temporales: no lo corras con `docker compose up` activo, porque los dos usan el puerto 61616.

## Estructura

```
backend/     API Spring Boot (Java 17)
mocks/       WireMock del sistema de ruteo externo
tests/       API (Newman), E2E (Playwright), carga (k6)
docs/        Documentación de la entrega
```

Detalle de la API y decisiones de diseño: [`backend/README.md`](backend/README.md).
