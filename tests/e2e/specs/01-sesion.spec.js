import { test, expect } from "@playwright/test";
import { login } from "./helpers.js";

test.describe("HU-01 Inicio de sesión", () => {
  test("sin sesión, una ruta protegida lleva al login", async ({ page }) => {
    await page.goto("/pedidos/nuevo");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("credenciales inválidas muestran el error y no entran", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Usuario").fill("operador");
    await page.getByLabel("Contraseña").fill("clave-incorrecta");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.getByRole("alert")).toContainText("Credenciales inválidas");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("login válido entra al dashboard y no guarda credenciales en localStorage", async ({ page }) => {
    await login(page);
    const enLocal = await page.evaluate(() => localStorage.getItem("logired_auth"));
    expect(enLocal).toBeNull();
  });
});
