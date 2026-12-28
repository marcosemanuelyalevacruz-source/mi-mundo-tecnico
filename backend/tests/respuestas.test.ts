import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import {
  crearProyecto,
  eliminarProyecto,
  ErrorProyecto,
  listarProyectos,
  renombrarProyecto,
} from "../src/baseDeDatos/proyectos.js";
import { ErrorHttp, proyectoAJson, traducirError } from "../src/servidor/respuestas.js";
import { ErrorNombreInvalido } from "../src/utilidades/limpiarNombre.js";

/** Ejecuta `operacion` y devuelve el error que lanza; falla si no lanza ninguno. */
function capturarError(operacion: () => unknown): unknown {
  try {
    operacion();
  } catch (error) {
    return error;
  }
  throw new Error("La operación debía lanzar un error y no lo hizo.");
}

describe("proyectoAJson", () => {
  let bd: DatabaseSync;

  beforeEach(() => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
  });

  afterEach(() => {
    bd.close();
  });

  it("convierte kanbanModificadoEn en kanban_modificado_en y no deja la clave en camelCase", () => {
    const json = proyectoAJson({ id: 7, nombre: "Mate", kanbanModificadoEn: "2026-12-27T10:00:00.000Z" });

    expect(json).toEqual({ id: 7, nombre: "Mate", kanban_modificado_en: "2026-12-27T10:00:00.000Z" });
    expect(json).not.toHaveProperty("kanbanModificadoEn");
  });

  it("con un proyecto real de la base, el valor coincide con la columna kanban_modificado_en", () => {
    crearProyecto(bd, "Mate");

    const json = proyectoAJson(listarProyectos(bd)[0]!);

    const columna = bd.prepare("SELECT kanban_modificado_en FROM proyecto").get();
    expect(json.kanban_modificado_en).toBe(columna?.["kanban_modificado_en"]);
    expect(json.kanban_modificado_en).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
  });

  it("devuelve solo id, nombre y kanban_modificado_en, aunque reciba más datos", () => {
    // Un ProyectoCreado trae carpetaFisica y carpetaRaizId: no deben salir al frontend.
    const creado = crearProyecto(bd, "Mate");
    const conDatosDeMas = { ...creado, kanbanModificadoEn: "2026-12-27T10:00:00.000Z" };

    const json = proyectoAJson(conDatosDeMas);

    expect(Object.keys(json).sort()).toEqual(["id", "kanban_modificado_en", "nombre"]);
    expect(JSON.stringify(json)).not.toContain(creado.carpetaFisica);
  });
});

describe("traducirError", () => {
  let bd: DatabaseSync;

  beforeEach(() => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
  });

  afterEach(() => {
    bd.close();
  });

  describe("subclases de ErrorProyecto, con errores reales", () => {
    it("ErrorProyectoDuplicado da 409", () => {
      crearProyecto(bd, "Mi Proyecto");

      const traducido = traducirError(capturarError(() => crearProyecto(bd, "mi-proyecto")));

      expect(traducido.estado).toBe(409);
      expect(traducido.cuerpo.error.codigo).toBe("NOMBRE_REPETIDO");
      expect(traducido.cuerpo.error.mensaje).toContain("Mi Proyecto");
    });

    it("ErrorProyectoNoEncontrado da 404", () => {
      const traducido = traducirError(capturarError(() => renombrarProyecto(bd, 999, "X")));

      expect(traducido.estado).toBe(404);
      expect(traducido.cuerpo.error.codigo).toBe("PROYECTO_NO_ENCONTRADO");
    });

    it("ErrorConfirmacionIncorrecta da 400", () => {
      const mate = crearProyecto(bd, "Mate");

      const traducido = traducirError(capturarError(() => eliminarProyecto(bd, mate.id, "mate")));

      expect(traducido.estado).toBe(400);
      expect(traducido.cuerpo.error.codigo).toBe("CONFIRMACION_INCORRECTA");
    });
  });

  describe("ErrorProyecto genérico", () => {
    it("un ErrorProyecto real (nombre de 101 caracteres) da 400 con el código genérico", () => {
      const error = capturarError(() => crearProyecto(bd, "a".repeat(101)));

      const traducido = traducirError(error);

      expect(traducido.estado).toBe(400);
      expect(traducido.cuerpo.error.codigo).toBe("DATOS_INVALIDOS");
    });

    it("un ErrorProyecto creado directamente también da 400, no 500", () => {
      const traducido = traducirError(new ErrorProyecto("regla de negocio"));

      expect(traducido.estado).toBe(400);
      expect(traducido.cuerpo.error.mensaje).toBe("regla de negocio");
    });
  });

  describe("otros errores", () => {
    it("ErrorNombreInvalido da 400", () => {
      const traducido = traducirError(capturarError(() => crearProyecto(bd, "///")));

      expect(traducido.estado).toBe(400);
      expect(traducido.cuerpo.error.codigo).toBe("NOMBRE_INVALIDO");
      expect(capturarError(() => crearProyecto(bd, "///"))).toBeInstanceOf(ErrorNombreInvalido);
    });

    it("ErrorHttp conserva su estado, su código y su mensaje", () => {
      const traducido = traducirError(new ErrorHttp(403, "HOST_NO_PERMITIDO", "Host no permitido."));

      expect(traducido).toEqual({
        estado: 403,
        cuerpo: { error: { codigo: "HOST_NO_PERMITIDO", mensaje: "Host no permitido." } },
      });
    });
  });

  describe("errores de lectura del cuerpo (los que lanza Express)", () => {
    it("entity.too.large da 413", () => {
      const traducido = traducirError({ status: 413, type: "entity.too.large", message: "request entity too large" });

      expect(traducido.estado).toBe(413);
      expect(traducido.cuerpo.error.codigo).toBe("CUERPO_MUY_GRANDE");
    });

    it("entity.parse.failed da 400 y no devuelve el detalle técnico del analizador", () => {
      const traducido = traducirError({
        status: 400,
        type: "entity.parse.failed",
        message: "Unexpected token } in JSON at position 12",
      });

      expect(traducido.estado).toBe(400);
      expect(traducido.cuerpo.error.codigo).toBe("JSON_INVALIDO");
      expect(traducido.cuerpo.error.mensaje).not.toContain("Unexpected token");
    });

    it("un error de cliente desconocido con status 4xx da ese status con código genérico", () => {
      const traducido = traducirError({ status: 415, type: "encoding.unsupported", message: "x" });

      expect(traducido.estado).toBe(415);
      expect(traducido.cuerpo.error.codigo).toBe("SOLICITUD_INVALIDA");
    });

    it("un objeto con status 500 no se toma como error del cliente", () => {
      expect(traducirError({ status: 500, type: "algo" }).estado).toBe(500);
    });
  });

  describe("errores inesperados", () => {
    it("un Error común da 500 con mensaje genérico, sin filtrar el detalle", () => {
      const traducido = traducirError(new Error("falló /home/ana/MiMundoTecnico/datos/mi-mundo.db"));

      expect(traducido.estado).toBe(500);
      expect(traducido.cuerpo.error.codigo).toBe("ERROR_INTERNO");
      expect(JSON.stringify(traducido.cuerpo)).not.toContain("/home/ana");
    });

    it.each([["un texto"], [null], [undefined], [42]])("un valor lanzado que no es Error (%j) da 500", (valor) => {
      expect(traducirError(valor).estado).toBe(500);
    });
  });

  it("todos los cuerpos tienen la forma { error: { codigo, mensaje } }", () => {
    const errores: unknown[] = [
      new ErrorProyecto("a"),
      new ErrorHttp(404, "RUTA_NO_ENCONTRADA", "b"),
      new Error("c"),
      { status: 413, type: "entity.too.large" },
    ];

    for (const error of errores) {
      const { cuerpo } = traducirError(error);
      expect(Object.keys(cuerpo)).toEqual(["error"]);
      expect(Object.keys(cuerpo.error).sort()).toEqual(["codigo", "mensaje"]);
      expect(cuerpo.error.mensaje.length).toBeGreaterThan(0);
    }
  });
});
