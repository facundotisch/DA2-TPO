/*
 * Prueba de carga (Eje C): 50 usuarios concurrentes durante 5 minutos sobre los 3 endpoints críticos.
 * Umbrales del PDF: p95 < 500 ms y tasa de error < 1 %. Si no se cumplen, k6 termina con código != 0.
 *
 *   k6 run -e BASE_URL=http://localhost:8080 -e OPERADOR_PASS=... tests/carga/k6-endpoints-criticos.js
 *
 * Variables opcionales: VUS (50) y DURACION (5m). El resumen queda en reportes/carga/.
 */
import http from "k6/http";
import { check, sleep } from "k6";
import encoding from "k6/encoding";

const BASE = __ENV.BASE_URL || "http://localhost:8080";
const AUTH = "Basic " + encoding.b64encode(`operador:${__ENV.OPERADOR_PASS}`);
const HEADERS = { Authorization: AUTH, "Content-Type": "application/json" };

export const options = {
  scenarios: {
    carga: { executor: "constant-vus", vus: Number(__ENV.VUS || 50), duration: __ENV.DURACION || "5m" },
  },
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    "http_req_duration{endpoint:listar_pedidos}": ["p(95)<500"],
    "http_req_duration{endpoint:crear_pedido}": ["p(95)<500"],
    "http_req_duration{endpoint:optimizar_ruta}": ["p(95)<500"],
  },
};

export function setup() {
  // Producto propio con stock de sobra: así el 409 por falta de stock no contamina la tasa de error.
  const res = http.post(
    `${BASE}/api/productos`,
    JSON.stringify({
      sku: `K6-${Date.now()}`,
      nombre: "Producto de prueba de carga",
      descripcion: "Generado por k6",
      categoria: "Carga",
      precio: 1000,
      moneda: "ARS",
      stockDisponible: 100000,
      stockBloqueado: 0,
    }),
    { headers: HEADERS },
  );
  if (res.status !== 201) throw new Error(`No se pudo crear el producto de carga: HTTP ${res.status} ${res.body}`);
  return { productoId: res.json().id };
}

export default function (data) {
  // 1) Listado de pedidos (lectura más frecuente)
  // Paginado, como lo usa un cliente real: sin paginar, cada iteración agrega un pedido y el
  // listado completo crece durante toda la prueba.
  const listado = http.get(`${BASE}/api/pedido?page=0&size=20`, {
    headers: HEADERS,
    tags: { endpoint: "listar_pedidos" },
  });
  check(listado, { "listar 200": (r) => r.status === 200 });

  // 2) Alta de pedido con Idempotency-Key (escritura con reserva de stock y outbox)
  const alta = http.post(
    `${BASE}/api/pedido`,
    JSON.stringify({
      clienteNombre: `Carga VU${__VU}`,
      direccionEntrega: "Av. Corrientes 1234, CABA",
      items: [{ productoId: data.productoId, cantidad: 1 }],
    }),
    { headers: { ...HEADERS, "Idempotency-Key": `k6-${__VU}-${__ITER}-${Date.now()}` }, tags: { endpoint: "crear_pedido" } },
  );
  check(alta, { "crear 200": (r) => r.status === 200 });

  // 3) Ruteo (servicio SOA reutilizable)
  const ruta = http.post(
    `${BASE}/api/ruteo/optimizar`,
    JSON.stringify({ direcciones: ["Depósito Central", "Florida 570", "Cabildo 2254"], criterio: "DISTANCIA_CORTA" }),
    { headers: HEADERS, tags: { endpoint: "optimizar_ruta" } },
  );
  check(ruta, { "ruteo 200": (r) => r.status === 200 });

  sleep(1);
}

export function handleSummary(data) {
  return {
    "reportes/carga/resumen-k6.json": JSON.stringify(data, null, 2),
    stdout: resumenEnTexto(data),
  };
}

function resumenEnTexto(data) {
  const p95 = (metrica) => {
    const valores = data.metrics[metrica]?.values;
    return valores ? `${valores["p(95)"].toFixed(1)} ms` : "sin datos";
  };
  return [
    "",
    `p95 total: ${p95("http_req_duration")} · errores: ${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)} %`,
    `p95 listar_pedidos: ${p95("http_req_duration{endpoint:listar_pedidos}")}`,
    `p95 crear_pedido: ${p95("http_req_duration{endpoint:crear_pedido}")}`,
    `p95 optimizar_ruta: ${p95("http_req_duration{endpoint:optimizar_ruta}")}`,
    `iteraciones: ${data.metrics.iterations.values.count}`,
    "",
  ].join("\n");
}
