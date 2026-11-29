import { test, expect } from "@playwright/test";
import { crearPedidoPorUI, login, registrarOperador } from "./helpers.js";

test.describe("HU-05 Aislamiento entre usuarios (BOLA)", () => {
  test("un operador no puede ver el pedido de otro cambiando el id en la URL", async ({ browser, request }) => {
    const ctxDuenio = await browser.newContext();
    const duenio = await ctxDuenio.newPage();
    await login(duenio);
    const id = await crearPedidoPorUI(duenio, `Privado ${Date.now()}`);
    await ctxDuenio.close();

    const otro = await registrarOperador(request);
    const ctxOtro = await browser.newContext();
    const intruso = await ctxOtro.newPage();
    await login(intruso, otro.user, otro.pass);
    await intruso.goto(`/pedidos/${id}`);
    await expect(intruso.getByRole("heading", { name: "Pedido no encontrado" })).toBeVisible();
    await expect(intruso.locator("body")).not.toContainText("Privado");
    await ctxOtro.close();
  });

  test("al cerrar sesión no se puede volver a una ruta protegida", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: /Cerrar Sesi/ }).click();
    await page.goto("/pedidos");
    await expect(page).toHaveURL(/\/login$/);
  });
});
