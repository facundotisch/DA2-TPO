import { expect } from "@playwright/test";

export const API = process.env.E2E_API_URL || "http://localhost:8080";
export const OPERADOR = { user: "operador", pass: process.env.E2E_OPERADOR_PASS || "" };

const basic = (u, p) => "Basic " + Buffer.from(`${u}:${p}`).toString("base64");

export async function login(page, user = OPERADOR.user, pass = OPERADOR.pass) {
  await page.goto("/login");
  await page.getByLabel("Usuario").fill(user);
  await page.getByLabel("Contraseña").fill(pass);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** Registra un operador nuevo por API (el registro público siempre crea OPERADOR). */
export async function registrarOperador(request) {
  const user = `e2e-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const pass = `Clave-${Math.random().toString(36).slice(2)}9`;
  const res = await request.post(`${API}/api/auth/register`, { data: { username: user, password: pass } });
  expect(res.status()).toBe(201);
  return { user, pass };
}

export async function pedidosDeOperador(request, user = OPERADOR.user, pass = OPERADOR.pass) {
  const res = await request.get(`${API}/api/pedido`, { headers: { Authorization: basic(user, pass) } });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

/** Completa el formulario de alta con el primer producto que tenga stock. */
export async function completarAlta(page, cliente) {
  await page.goto("/pedidos/nuevo");
  await page.getByLabel("Cliente").fill(cliente);
  await page.getByLabel("Dirección de entrega").fill("Florida 570, CABA");
  const select = page.locator("#producto-0");
  await expect(select.locator("option")).not.toHaveCount(1);
  const valor = await select.locator("option:not([disabled]):not([value=''])").first().getAttribute("value");
  await select.selectOption(valor);
  await page.locator("#cantidad-0").fill("1");
}

export async function crearPedidoPorUI(page, cliente) {
  await completarAlta(page, cliente);
  await page.getByRole("button", { name: "Crear pedido" }).click();
  await expect(page).toHaveURL(/\/pedidos\/\d+$/);
  return Number(page.url().split("/").pop());
}
