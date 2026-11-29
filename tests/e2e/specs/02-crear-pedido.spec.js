import { test, expect } from "@playwright/test";
import { completarAlta, crearPedidoPorUI, login, pedidosDeOperador } from "./helpers.js";

test.describe("HU-02 Alta de pedido desde el catálogo", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("camino feliz: el pedido nace CREADO con total calculado por el backend @responsive", async ({ page }) => {
    const cliente = `Cliente E2E ${Date.now()}`;
    await crearPedidoPorUI(page, cliente);
    await expect(page.locator(".detail-card")).toContainText(cliente);
    await expect(page.locator(".status-badge")).toHaveText("Creado");
    await expect(page.locator(".detail-total")).not.toHaveText(/^\$\s*0$/);
  });

  test("validación: sin productos no se envía y se informa el error", async ({ page }) => {
    await page.goto("/pedidos/nuevo");
    await page.getByLabel("Cliente").fill("Sin productos");
    await page.getByLabel("Dirección de entrega").fill("Florida 570");
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByRole("alert")).toContainText("al menos un producto");
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
  });

  test("doble clic en Crear genera un único pedido (Idempotency-Key)", async ({ page, request }) => {
    const cliente = `Doble clic ${Date.now()}`;
    await completarAlta(page, cliente);
    await page.getByRole("button", { name: "Crear pedido" }).dblclick();
    await expect(page).toHaveURL(/\/pedidos\/\d+$/);
    const pedidos = await pedidosDeOperador(request);
    expect(pedidos.filter((p) => p.clienteNombre === cliente)).toHaveLength(1);
  });
});
