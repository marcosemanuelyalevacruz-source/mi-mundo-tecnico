import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import { LARGO_MAXIMO_NOMBRE } from "../src/baseDeDatos/esquema.js";
import { crearProyecto, ErrorProyecto } from "../src/baseDeDatos/proyectos.js";
import { ErrorNombreInvalido } from "../src/utilidades/limpiarNombre.js";

/** Cuenta las filas de una tabla. */
function contar(bd: DatabaseSync, tabla: "proyecto" | "carpeta"): number {
  const fila = bd.prepare(`SELECT COUNT(*) AS total FROM ${tabla}`).get();
  return Number(fila?.["total"]);
}

describe("crearProyecto", () => {
  let bd: DatabaseSync;

  beforeEach(() => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
  });

  afterEach(() => {
    bd.close();
  });

  describe("caso correcto", () => {
    it("guarda el proyecto con carpeta_fisica = nombre-limpio-id", () => {
      const proyecto = crearProyecto(bd, "Mi Proyecto: Año 2026!");

      expect(proyecto.nombre).toBe("Mi Proyecto: Año 2026!");
      expect(proyecto.carpetaFisica).toBe(`mi-proyecto-ano-2026-${proyecto.id}`);

      const fila = bd.prepare("SELECT * FROM proyecto WHERE id = ?").get(proyecto.id);
      expect(fila?.["nombre"]).toBe("Mi Proyecto: Año 2026!");
      expect(fila?.["carpeta_fisica"]).toBe(proyecto.carpetaFisica);
      expect(String(fila?.["kanban_modificado_en"])).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    });

    it("crea la carpeta raíz con el mismo nombre del proyecto y sin padre", () => {
      const proyecto = crearProyecto(bd, "Matemáticas");

      const fila = bd.prepare("SELECT * FROM carpeta WHERE id = ?").get(proyecto.carpetaRaizId);
      expect(fila?.["nombre"]).toBe("Matemáticas");
      expect(fila?.["carpeta_padre_id"]).toBeNull();
      expect(fila?.["proyecto_id"]).toBe(proyecto.id);
    });

    it("dos proyectos con nombres distintos tienen carpetas físicas distintas", () => {
      const primero = crearProyecto(bd, "Matemáticas 1");
      const segundo = crearProyecto(bd, "Matemáticas 2");

      expect(primero.carpetaFisica).not.toBe(segundo.carpetaFisica);
    });
  });

  // Decisión 63: dos nombres que se limpian igual cuentan como el mismo nombre.
  describe("unicidad por nombre limpio (decisión 63)", () => {
    it.each([
      ["Mi Proyecto", "mi-proyecto"],
      ["Año", "ano"],
      ["Año", "ANO"],
      ["Ñandú", "NANDU"],
      ["Mi   Proyecto!", "mi proyecto"],
    ])("rechaza %j si ya existe %j", (existente, nuevo) => {
      crearProyecto(bd, existente);

      expect(() => crearProyecto(bd, nuevo)).toThrow(ErrorProyecto);
      expect(() => crearProyecto(bd, existente)).toThrow(ErrorProyecto);
    });

    it("no deja ninguna fila a medias al rechazar el equivalente", () => {
      crearProyecto(bd, "Mi Proyecto");

      expect(() => crearProyecto(bd, "mi-proyecto")).toThrow(ErrorProyecto);
      expect(contar(bd, "proyecto")).toBe(1);
      expect(contar(bd, "carpeta")).toBe(1);
    });

    it("el mensaje nombra el proyecto que ya existe", () => {
      crearProyecto(bd, "Mi Proyecto");

      expect(() => crearProyecto(bd, "mi-proyecto")).toThrow(/Mi Proyecto/);
    });

    it("acepta nombres que solo se parecen: otro número o un sufijo distinto", () => {
      crearProyecto(bd, "Mi Proyecto");

      expect(() => crearProyecto(bd, "Mi Proyecto 2")).not.toThrow();
      expect(() => crearProyecto(bd, "Mi Proyecto 2 b")).not.toThrow();
      expect(contar(bd, "proyecto")).toBe(3);
    });

    it("ignora un proyecto guardado con un nombre que no se puede limpiar", () => {
      // Un nombre así solo existiría si alguien insertó directo en la base.
      bd.prepare("INSERT INTO proyecto (nombre) VALUES ('???')").run();

      expect(() => crearProyecto(bd, "Notas")).not.toThrow();
    });
  });

  describe("datos inválidos", () => {
    it("rechaza un nombre repetido sin distinguir mayúsculas y no deja nada a medias", () => {
      crearProyecto(bd, "Notas");

      expect(() => crearProyecto(bd, "NOTAS")).toThrow(ErrorProyecto);
      expect(contar(bd, "proyecto")).toBe(1);
      expect(contar(bd, "carpeta")).toBe(1);
    });

    it("lanza ErrorNombreInvalido si el nombre no tiene letras ni números", () => {
      expect(() => crearProyecto(bd, "///")).toThrow(ErrorNombreInvalido);
      expect(contar(bd, "proyecto")).toBe(0);
    });

    it("lanza ErrorNombreInvalido si el valor no es texto", () => {
      expect(() => crearProyecto(bd, 123 as unknown as string)).toThrow(ErrorNombreInvalido);
      expect(contar(bd, "proyecto")).toBe(0);
    });

    it("con ../../x no usa el nombre como ruta: la carpeta física queda segura", () => {
      const proyecto = crearProyecto(bd, "../../x");

      expect(proyecto.carpetaFisica).toBe(`x-${proyecto.id}`);
      expect(proyecto.carpetaFisica).not.toMatch(/[/.]/);
    });
  });

  describe("casos límite", () => {
    it("lanza ErrorNombreInvalido con un nombre vacío o de solo espacios", () => {
      expect(() => crearProyecto(bd, "")).toThrow(ErrorNombreInvalido);
      expect(() => crearProyecto(bd, "   ")).toThrow(ErrorNombreInvalido);
    });

    it("acepta un nombre de 100 caracteres y rechaza uno de 101 con ErrorProyecto", () => {
      expect(() => crearProyecto(bd, "a".repeat(LARGO_MAXIMO_NOMBRE))).not.toThrow();
      expect(() => crearProyecto(bd, "b".repeat(LARGO_MAXIMO_NOMBRE + 1))).toThrow(ErrorProyecto);
      expect(contar(bd, "proyecto")).toBe(1);
    });

    it("guarda el nombre sin los espacios de los extremos", () => {
      const proyecto = crearProyecto(bd, "  Notas  ");
      expect(proyecto.nombre).toBe("Notas");
    });

    it("los espacios de los extremos no esquivan la regla de nombre repetido", () => {
      crearProyecto(bd, "Notas");
      expect(() => crearProyecto(bd, " notas ")).toThrow(ErrorProyecto);
    });
  });

  describe("transacción", () => {
    it("si falla la carpeta raíz, se deshace también el proyecto", () => {
      // Se fuerza el error con un trigger que impide insertar carpetas.
      bd.exec(`
        CREATE TRIGGER falla_al_crear_carpeta BEFORE INSERT ON carpeta
        BEGIN SELECT RAISE(ABORT, 'error forzado por la prueba'); END;
      `);

      expect(() => crearProyecto(bd, "Notas")).toThrow(/error forzado/);

      expect(contar(bd, "proyecto")).toBe(0);
      expect(bd.isTransaction).toBe(false);
    });

    it("tras un error, la base sigue sirviendo para crear otro proyecto", () => {
      expect(() => crearProyecto(bd, "///")).toThrow();
      expect(() => crearProyecto(bd, "Bueno")).not.toThrow();
    });
  });

  describe("sin tocar el disco", () => {
    it("proyectos.ts no importa ningún módulo de archivos", () => {
      const codigo = readFileSync(new URL("../src/baseDeDatos/proyectos.ts", import.meta.url), "utf8");
      expect(codigo).not.toMatch(/node:fs|from "fs"|node:child_process/);
    });
  });
});
