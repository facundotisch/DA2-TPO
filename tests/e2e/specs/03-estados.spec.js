import { test, expect } from "@playwright/test";
import { crearPedidoPorUI, login } from "./helpers.js";

test.describe("HU-03 Ciclo de vida del pedido (patrón State)", () => {
  test("transición inválida se rechaza (409) y el ciclo válido llega a ENTREGADO", async ({ page }) => {
    await login(page);
    await crearPedidoPorUI(page, `Estados ${Date.now()}`);

    await page.getByRole("button", { name: "Marcar entregado" }).click();
    await expect(page.getByRole("status")).toContainText(/ASIGNADO antes|no se puede|inválid/i);
    await expect(page.locator(".status-badge")).toHaveText("Creado");

    for (const [boton, estado] of [
      ["Asignar", "Asignado"],
      ["Poner en ruta", "En ruta"],
      ["Marcar entregado", "Entregado"],
    ]) {
      await page.getByRole("button", { name: boton }).click();
      await expect(page.locator(".status-badge")).toHaveText(estado);
    }
  });
});
