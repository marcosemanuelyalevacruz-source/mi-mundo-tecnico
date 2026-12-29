/**
 * Pruebas de `confirmacion.ts`: la regla que habilita el botón "Eliminar".
 * No necesitan navegador simulado porque la función es pura.
 */
import { describe, expect, it } from "vitest";
import { confirmacionCoincide } from "./confirmacion";

describe("confirmacionCoincide", () => {
  it("acepta el nombre escrito exactamente igual", () => {
    expect(confirmacionCoincide("Matemática", "Matemática")).toBe(true);
  });

  it("acepta un nombre con espacios y símbolos si se escribe idéntico", () => {
    expect(confirmacionCoincide("Tesis 2026 (final)", "Tesis 2026 (final)")).toBe(true);
  });

  it("rechaza si cambian las mayúsculas", () => {
    expect(confirmacionCoincide("Matemática", "matemática")).toBe(false);
  });

  it("rechaza si falta una tilde", () => {
    expect(confirmacionCoincide("Matemática", "Matematica")).toBe(false);
  });

  it("rechaza si sobra un espacio al final", () => {
    expect(confirmacionCoincide("Matemática", "Matemática ")).toBe(false);
  });

  it("rechaza si sobra un espacio al principio", () => {
    expect(confirmacionCoincide("Matemática", " Matemática")).toBe(false);
  });

  it("rechaza un texto que es solo el principio del nombre", () => {
    expect(confirmacionCoincide("Matemática", "Matemát")).toBe(false);
  });

  it("rechaza un texto que contiene el nombre y algo más", () => {
    expect(confirmacionCoincide("Mate", "Matemática")).toBe(false);
  });

  it("rechaza el cuadro vacío", () => {
    expect(confirmacionCoincide("Matemática", "")).toBe(false);
  });

  it("rechaza el cuadro vacío aunque el nombre también lo sea", () => {
    expect(confirmacionCoincide("", "")).toBe(false);
  });

  it("rechaza la misma letra con tilde escrita en otra forma Unicode, igual que el servidor", () => {
    // "á" como un solo carácter (U+00E1) frente a "a" + tilde combinada (U+0061 U+0301).
    expect(confirmacionCoincide("Matem\u00e1tica", "Matema\u0301tica")).toBe(false);
  });
});
