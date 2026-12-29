/**
 * Pruebas de `ejecutarOperacion.ts`. Sin navegador simulado: solo funciones.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CODIGO_ERROR_DESCONOCIDO, ErrorApi } from "../api/clienteApi";
import { ejecutarOperacion } from "./ejecutarOperacion";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ejecutarOperacion", () => {
  it("si la operación sale bien, devuelve exito y su valor", async () => {
    const resultado = await ejecutarOperacion(() => Promise.resolve(42));

    expect(resultado).toEqual({ exito: true, valor: 42 });
  });

  it("si la operación falla con ErrorApi, devuelve ese mismo error sin lanzar", async () => {
    const errorOriginal = new ErrorApi(409, "NOMBRE_REPETIDO", "Ya existe un proyecto con ese nombre.");

    const resultado = await ejecutarOperacion(() => Promise.reject(errorOriginal));

    expect(resultado).toEqual({ exito: false, error: errorOriginal });
    if (!resultado.exito) {
      expect(resultado.error).toBe(errorOriginal);
    }
  });

  it("si falla con otro tipo de error, devuelve un ErrorApi genérico y lo anota en la consola", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const resultado = await ejecutarOperacion(() => Promise.reject(new TypeError("detalle interno")));

    expect(resultado.exito).toBe(false);
    if (!resultado.exito) {
      expect(resultado.error).toBeInstanceOf(ErrorApi);
      expect(resultado.error.codigo).toBe(CODIGO_ERROR_DESCONOCIDO);
      expect(resultado.error.message).not.toContain("detalle interno");
    }
    expect(consola).toHaveBeenCalledTimes(1);
  });

  it("si la operación lanza de forma síncrona, también lo captura", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const resultado = await ejecutarOperacion(() => {
      throw new Error("falló antes de empezar");
    });

    expect(resultado.exito).toBe(false);
    expect(consola).toHaveBeenCalledTimes(1);
  });

  it("no anota en la consola los errores esperados de la API", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await ejecutarOperacion(() => Promise.reject(new ErrorApi(404, "PROYECTO_NO_ENCONTRADO", "No existe.")));

    expect(consola).not.toHaveBeenCalled();
  });
});
