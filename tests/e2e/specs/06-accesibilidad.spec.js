import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { crearPedidoPorUI, login } from "./helpers.js";

// WCAG 2.2 AA: sin violaciones críticas ni serias en las pantallas principales (axe-core).
const analizar = async (page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return violations
    .filter((v) => ["critical", "serious"].includes(v.impact))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
};

test.describe("Accesibilidad (axe-core, WCAG 2.2 AA)", () => {
  test("login sin violaciones graves @responsive", async ({ page }) => {
    await page.goto("/login");
    expect(await analizar(page)).toEqual([]);
  });

  test("pantallas autenticadas sin violaciones graves @responsive", async ({ page }) => {
    await login(page);
    const id = await crearPedidoPorUI(page, `A11y ${Date.now()}`);
    for (const ruta of ["/dashboard", "/pedidos", "/pedidos/nuevo", `/pedidos/${id}`, `/pedidos/${id}/editar`]) {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      expect(await analizar(page), `Violaciones en ${ruta}`).toEqual([]);
    }
  });
});
