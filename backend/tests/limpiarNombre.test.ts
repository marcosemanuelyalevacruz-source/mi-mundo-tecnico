import { describe, expect, it } from "vitest";
import {
  ErrorNombreInvalido,
  LARGO_MAXIMO_CARPETA,
  LARGO_MAXIMO_NOMBRE_LIMPIO,
  limpiarNombre,
} from "../src/utilidades/limpiarNombre.js";

describe("limpiarNombre", () => {
  describe("caso correcto", () => {
    it("quita tildes, pasa a minúsculas y reemplaza símbolos por guiones", () => {
      expect(limpiarNombre("Mi Proyecto: Año 2026!")).toBe("mi-proyecto-ano-2026");
    });
  });

  describe("datos inválidos", () => {
    it("no permite salir de la carpeta con ../", () => {
      expect(limpiarNombre("../../x")).toBe("x");
    });

    it("lanza ErrorNombreInvalido si solo hay símbolos", () => {
      expect(() => limpiarNombre("///")).toThrow(ErrorNombreInvalido);
    });

    it("lanza ErrorNombreInvalido si el valor no es texto", () => {
      expect(() => limpiarNombre(123 as unknown as string)).toThrow(ErrorNombreInvalido);
      expect(() => limpiarNombre(undefined as unknown as string)).toThrow(ErrorNombreInvalido);
    });
  });

  describe("casos límite", () => {
    it("lanza ErrorNombreInvalido con un nombre vacío", () => {
      expect(() => limpiarNombre("")).toThrow(ErrorNombreInvalido);
    });

    it("recorta un nombre largo y deja lugar para el sufijo -id", () => {
      const limpio = limpiarNombre("a".repeat(300));
      expect(limpio).toHaveLength(LARGO_MAXIMO_NOMBRE_LIMPIO);
      // Con el id más largo posible en SQLite, no supera el límite de Linux.
      expect(`${limpio}-9223372036854775807`.length).toBeLessThanOrEqual(LARGO_MAXIMO_CARPETA);
    });

    it("no deja un guion al final después de recortar", () => {
      const nombre = `${"a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO - 1)} b`;
      expect(limpiarNombre(nombre)).toBe("a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO - 1));
    });

    it("no recorta un nombre de exactamente el largo máximo", () => {
      const nombre = "a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO);
      expect(limpiarNombre(nombre)).toBe(nombre);
    });

    it("los símbolos del principio no gastan largo del nombre", () => {
      const nombre = `!!!${"a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO)}`;
      expect(limpiarNombre(nombre)).toBe("a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO));
    });
  });
});
