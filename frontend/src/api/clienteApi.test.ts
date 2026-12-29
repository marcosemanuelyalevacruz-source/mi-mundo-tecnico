/**
 * Pruebas de `clienteApi.ts`.
 *
 * No usan el servidor real: `fetch` se reemplaza por una función simulada que
 * devuelve la respuesta que cada prueba prepara, y luego se revisa qué pidió
 * el cliente (dirección, método, cabecera y cuerpo).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CODIGO_ERROR_DESCONOCIDO,
  CODIGO_RESPUESTA_INVALIDA,
  CODIGO_SIN_CONEXION,
  crearProyecto,
  eliminarProyecto,
  ErrorApi,
  ESTADO_SIN_RESPUESTA,
  listarProyectos,
  renombrarProyecto,
} from "./clienteApi";

const PROYECTO = { id: 7, nombre: "Matemática", kanban_modificado_en: "2026-12-28T15:30:00.000Z" };

/** `fetch` simulado: cada prueba decide qué devuelve. */
const fetchSimulado = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchSimulado);
});

afterEach(() => {
  fetchSimulado.mockReset();
  vi.unstubAllGlobals();
});

/** Prepara una respuesta JSON del servidor con el estado HTTP indicado. */
function responderJson(estado: number, cuerpo: unknown): void {
  fetchSimulado.mockResolvedValueOnce(
    new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }),
  );
}

/** Prepara el cuerpo de error que envía el servidor, por ejemplo `{"error": {"codigo", "mensaje"}}`. */
function responderError(estado: number, codigo: string, mensaje: string): void {
  responderJson(estado, { error: { codigo, mensaje } });
}

/** Devuelve lo que el cliente le pidió a `fetch` en su única llamada. */
function llamadaRealizada(): { direccion: unknown; opciones: RequestInit } {
  expect(fetchSimulado).toHaveBeenCalledTimes(1);
  const [direccion, opciones] = fetchSimulado.mock.calls[0] ?? [];
  return { direccion, opciones: opciones ?? {} };
}

/** Espera que la promesa falle con un {@link ErrorApi} y lo devuelve para revisarlo. */
async function capturarError(promesa: Promise<unknown>): Promise<ErrorApi> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof ErrorApi) {
      return error;
    }
    throw error;
  }
  throw new Error("Se esperaba un ErrorApi, pero la llamada terminó bien.");
}

describe("listarProyectos", () => {
  it("pide GET /api/proyectos, sin cuerpo y sin Content-Type", async () => {
    responderJson(200, [PROYECTO]);

    await listarProyectos();

    const { direccion, opciones } = llamadaRealizada();
    expect(direccion).toBe("/api/proyectos");
    expect(opciones.method).toBe("GET");
    expect(opciones.body).toBeUndefined();
    expect(opciones.headers).toBeUndefined();
  });

  it("devuelve los proyectos que envía el servidor", async () => {
    responderJson(200, [PROYECTO, { ...PROYECTO, id: 8, nombre: "Física" }]);

    expect(await listarProyectos()).toEqual([PROYECTO, { ...PROYECTO, id: 8, nombre: "Física" }]);
  });

  it("devuelve una lista vacía si no hay proyectos", async () => {
    responderJson(200, []);

    expect(await listarProyectos()).toEqual([]);
  });

  it("no se rompe si el servidor agrega un campo nuevo a los proyectos", async () => {
    responderJson(200, [{ ...PROYECTO, color: "rojo" }]);

    const proyectos = await listarProyectos();

    expect(proyectos).toHaveLength(1);
    expect(proyectos[0]).toMatchObject(PROYECTO);
  });

  it("falla con RESPUESTA_INVALIDA si la respuesta no es una lista", async () => {
    responderJson(200, PROYECTO);

    const error = await capturarError(listarProyectos());

    expect(error.codigo).toBe(CODIGO_RESPUESTA_INVALIDA);
  });

  it("falla con RESPUESTA_INVALIDA si a un proyecto le falta un campo", async () => {
    responderJson(200, [{ id: 7, nombre: "Matemática" }]);

    const error = await capturarError(listarProyectos());

    expect(error.codigo).toBe(CODIGO_RESPUESTA_INVALIDA);
  });

  it("falla con RESPUESTA_INVALIDA si un campo tiene el tipo equivocado", async () => {
    responderJson(200, [{ ...PROYECTO, id: "7" }]);

    const error = await capturarError(listarProyectos());

    expect(error.codigo).toBe(CODIGO_RESPUESTA_INVALIDA);
  });

  it("falla con RESPUESTA_INVALIDA si una respuesta exitosa no es JSON", async () => {
    fetchSimulado.mockResolvedValueOnce(new Response("no soy JSON", { status: 200 }));

    const error = await capturarError(listarProyectos());

    expect(error.codigo).toBe(CODIGO_RESPUESTA_INVALIDA);
    expect(error.estado).toBe(200);
  });
});

describe("crearProyecto", () => {
  it("envía POST /api/proyectos con Content-Type JSON y el nombre en el cuerpo", async () => {
    responderJson(201, PROYECTO);

    await crearProyecto("Matemática");

    const { direccion, opciones } = llamadaRealizada();
    expect(direccion).toBe("/api/proyectos");
    expect(opciones.method).toBe("POST");
    expect(opciones.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(opciones.body))).toEqual({ nombre: "Matemática" });
  });

  it("devuelve el proyecto creado", async () => {
    responderJson(201, PROYECTO);

    expect(await crearProyecto("Matemática")).toEqual(PROYECTO);
  });

  it("no se rompe si el servidor agrega un campo nuevo al proyecto creado", async () => {
    responderJson(201, { ...PROYECTO, color: "rojo" });

    expect(await crearProyecto("Matemática")).toMatchObject(PROYECTO);
  });

  it("convierte un 400 en un ErrorApi con el código y el mensaje del servidor", async () => {
    responderError(400, "NOMBRE_INVALIDO", "El nombre no puede estar vacío.");

    const error = await capturarError(crearProyecto(""));

    expect(error.estado).toBe(400);
    expect(error.codigo).toBe("NOMBRE_INVALIDO");
    expect(error.message).toBe("El nombre no puede estar vacío.");
  });

  it("convierte un 409 en un ErrorApi con el código y el mensaje del servidor", async () => {
    responderError(409, "NOMBRE_REPETIDO", "Ya existe un proyecto con ese nombre.");

    const error = await capturarError(crearProyecto("Matemática"));

    expect(error.estado).toBe(409);
    expect(error.codigo).toBe("NOMBRE_REPETIDO");
    expect(error.message).toBe("Ya existe un proyecto con ese nombre.");
  });
});

describe("renombrarProyecto", () => {
  it("envía PATCH /api/proyectos/7 con Content-Type JSON y el nombre en el cuerpo", async () => {
    responderJson(200, { ...PROYECTO, nombre: "Álgebra" });

    await renombrarProyecto(7, "Álgebra");

    const { direccion, opciones } = llamadaRealizada();
    expect(direccion).toBe("/api/proyectos/7");
    expect(opciones.method).toBe("PATCH");
    expect(opciones.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(opciones.body))).toEqual({ nombre: "Álgebra" });
  });

  it("devuelve el proyecto con su nombre nuevo", async () => {
    responderJson(200, { ...PROYECTO, nombre: "Álgebra" });

    expect(await renombrarProyecto(7, "Álgebra")).toEqual({ ...PROYECTO, nombre: "Álgebra" });
  });

  it("convierte un 404 en un ErrorApi", async () => {
    responderError(404, "PROYECTO_NO_ENCONTRADO", "No existe el proyecto 7.");

    const error = await capturarError(renombrarProyecto(7, "Álgebra"));

    expect(error.estado).toBe(404);
    expect(error.codigo).toBe("PROYECTO_NO_ENCONTRADO");
  });

  it("convierte un 409 en un ErrorApi", async () => {
    responderError(409, "NOMBRE_REPETIDO", "Ya existe un proyecto con ese nombre.");

    const error = await capturarError(renombrarProyecto(7, "Física"));

    expect(error.estado).toBe(409);
    expect(error.codigo).toBe("NOMBRE_REPETIDO");
  });
});

describe("eliminarProyecto", () => {
  it("envía DELETE /api/proyectos/7 con Content-Type JSON y la confirmación en el cuerpo", async () => {
    fetchSimulado.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await eliminarProyecto(7, "Matemática");

    const { direccion, opciones } = llamadaRealizada();
    expect(direccion).toBe("/api/proyectos/7");
    expect(opciones.method).toBe("DELETE");
    expect(opciones.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(opciones.body))).toEqual({ confirmacion: "Matemática" });
  });

  it("con un 204 termina bien y no intenta leer JSON", async () => {
    const respuesta = new Response(null, { status: 204 });
    const leerJson = vi.spyOn(respuesta, "json");
    fetchSimulado.mockResolvedValueOnce(respuesta);

    await expect(eliminarProyecto(7, "Matemática")).resolves.toBeUndefined();

    expect(leerJson).not.toHaveBeenCalled();
  });

  it("convierte un 400 de confirmación incorrecta en un ErrorApi", async () => {
    responderError(400, "CONFIRMACION_INCORRECTA", "El texto escrito no coincide con el nombre.");

    const error = await capturarError(eliminarProyecto(7, "matemática"));

    expect(error.estado).toBe(400);
    expect(error.codigo).toBe("CONFIRMACION_INCORRECTA");
  });

  it("convierte un 404 en un ErrorApi", async () => {
    responderError(404, "PROYECTO_NO_ENCONTRADO", "No existe el proyecto 7.");

    const error = await capturarError(eliminarProyecto(7, "Matemática"));

    expect(error.estado).toBe(404);
    expect(error.codigo).toBe("PROYECTO_NO_ENCONTRADO");
  });
});

describe("errores que no vienen en el formato de la API", () => {
  it("si no hay conexión, falla con estado 0 y código SIN_CONEXION", async () => {
    fetchSimulado.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const error = await capturarError(listarProyectos());

    expect(error.estado).toBe(ESTADO_SIN_RESPUESTA);
    expect(error.codigo).toBe(CODIGO_SIN_CONEXION);
  });

  it("si un error llega sin cuerpo (proxy con el servidor apagado), usa un mensaje genérico y conserva el estado", async () => {
    fetchSimulado.mockResolvedValueOnce(new Response(null, { status: 500 }));

    const error = await capturarError(listarProyectos());

    expect(error.estado).toBe(500);
    expect(error.codigo).toBe(CODIGO_ERROR_DESCONOCIDO);
  });

  it("si un error trae un JSON con otra forma, usa el mensaje genérico", async () => {
    responderJson(500, { error: "algo falló" });

    const error = await capturarError(crearProyecto("Matemática"));

    expect(error.estado).toBe(500);
    expect(error.codigo).toBe(CODIGO_ERROR_DESCONOCIDO);
  });

  it("el mensaje genérico no repite texto del cuerpo que no tiene el formato esperado", async () => {
    fetchSimulado.mockResolvedValueOnce(new Response("<html>detalle interno</html>", { status: 502 }));

    const error = await capturarError(listarProyectos());

    expect(error.message).not.toContain("detalle interno");
  });
});
