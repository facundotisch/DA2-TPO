import { test, expect } from "@playwright/test";
import { crearPedidoPorUI, login } from "./helpers.js";

test.describe("HU-04 Edición concurrente", () => {
  test("dos usuarios editan el mismo pedido: el segundo recibe 412 y no pisa el cambio", async ({ browser }) => {
    const contexto = await browser.newContext();
    const pagina1 = await contexto.newPage();
    await login(pagina1);
    const id = await crearPedidoPorUI(pagina1, `Concurrencia ${Date.now()}`);

    // Segunda sesión independiente (otro navegador/pestaña con su propio login).
    const contexto2 = await browser.newContext();
    const pagina2 = await contexto2.newPage();
    await login(pagina2);
    await pagina1.goto(`/pedidos/${id}/editar`);
    await pagina2.goto(`/pedidos/${id}/editar`);
    await expect(pagina1.getByLabel("Descripción")).not.toHaveValue("");
    await expect(pagina2.getByLabel("Descripción")).not.toHaveValue("");

    await pagina1.getByLabel("Descripción").fill("Cambio de la pestaña 1");
    await pagina1.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(pagina1).toHaveURL(new RegExp(`/pedidos/${id}$`));

    await pagina2.getByLabel("Descripción").fill("Cambio de la pestaña 2");
    await pagina2.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(pagina2.getByRole("alert")).toContainText(/cambió|ETag/i);

    await pagina1.reload();
    await expect(pagina1.locator(".detail-card")).toContainText("Cambio de la pestaña 1");
    await contexto.close();
    await contexto2.close();
  });
});
