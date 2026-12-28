import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import { LARGO_MAXIMO_NOMBRE } from "../src/baseDeDatos/esquema.js";
import {
  crearProyecto,
  eliminarProyecto,
  ErrorConfirmacionIncorrecta,
  ErrorProyecto,
  ErrorProyectoDuplicado,
  ErrorProyectoNoEncontrado,
  listarProyectos,
  renombrarProyecto,
} from "../src/baseDeDatos/proyectos.js";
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

    it("devuelve también la fecha del Kanban, igual a la guardada en la base", () => {
      const proyecto = crearProyecto(bd, "Mate");

      const columna = bd.prepare("SELECT kanban_modificado_en FROM proyecto WHERE id = ?").get(proyecto.id);
      expect(proyecto.kanbanModificadoEn).toBe(columna?.["kanban_modificado_en"]);
      expect(proyecto.kanbanModificadoEn).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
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

describe("subclases de error de crearProyecto", () => {
  it("un nombre equivalente lanza ErrorProyectoDuplicado, que sigue siendo un ErrorProyecto", () => {
    const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
    crearProyecto(bd, "Mi Proyecto");

    const intento = () => crearProyecto(bd, "mi-proyecto");
    expect(intento).toThrow(ErrorProyectoDuplicado);
    expect(intento).toThrow(ErrorProyecto);
    bd.close();
  });

  it("un nombre demasiado largo es un ErrorProyecto, pero no un duplicado", () => {
    const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);

    try {
      crearProyecto(bd, "a".repeat(LARGO_MAXIMO_NOMBRE + 1));
      expect.unreachable("debía lanzar un error");
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorProyecto);
      expect(error).not.toBeInstanceOf(ErrorProyectoDuplicado);
    }
    bd.close();
  });
});

describe("listarProyectos, renombrarProyecto y eliminarProyecto", () => {
  let bd: DatabaseSync;

  beforeEach(() => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
  });

  afterEach(() => {
    bd.close();
  });

  /** Lee el nombre del proyecto y el de su carpeta raíz. */
  function leerNombres(id: number): { proyecto: unknown; raiz: unknown; carpetaFisica: unknown } {
    const proyecto = bd.prepare("SELECT nombre, carpeta_fisica FROM proyecto WHERE id = ?").get(id);
    const raiz = bd
      .prepare("SELECT nombre FROM carpeta WHERE proyecto_id = ? AND carpeta_padre_id IS NULL")
      .get(id);
    return {
      proyecto: proyecto?.["nombre"],
      raiz: raiz?.["nombre"],
      carpetaFisica: proyecto?.["carpeta_fisica"],
    };
  }

  describe("listarProyectos", () => {
    it("devuelve una lista vacía si no hay proyectos", () => {
      expect(listarProyectos(bd)).toEqual([]);
    });

    it("devuelve id, nombre y fecha del Kanban, ordenados por nombre sin distinguir mayúsculas", () => {
      crearProyecto(bd, "beta");
      crearProyecto(bd, "Alfa");
      crearProyecto(bd, "Gamma");

      const lista = listarProyectos(bd);

      expect(lista.map((p) => p.nombre)).toEqual(["Alfa", "beta", "Gamma"]);
      expect(Object.keys(lista[0] ?? {}).sort()).toEqual(["id", "kanbanModificadoEn", "nombre"]);
    });
  });

  describe("renombrarProyecto: caso correcto", () => {
    it("cambia el nombre del proyecto y el de su carpeta raíz, y no toca carpeta_fisica", () => {
      const creado = crearProyecto(bd, "Viejo");

      const renombrado = renombrarProyecto(bd, creado.id, "Nuevo Nombre");

      expect(renombrado.nombre).toBe("Nuevo Nombre");
      expect(leerNombres(creado.id)).toEqual({
        proyecto: "Nuevo Nombre",
        raiz: "Nuevo Nombre",
        carpetaFisica: creado.carpetaFisica,
      });
    });

    it("no modifica las subcarpetas ni la fecha del Kanban", () => {
      const creado = crearProyecto(bd, "Viejo");
      bd.prepare(
        "INSERT INTO carpeta (nombre, carpeta_padre_id, proyecto_id) VALUES ('apuntes', ?, ?)",
      ).run(creado.carpetaRaizId, creado.id);
      const antes = listarProyectos(bd)[0]?.kanbanModificadoEn;

      const renombrado = renombrarProyecto(bd, creado.id, "Nuevo");

      const sub = bd.prepare("SELECT nombre FROM carpeta WHERE nombre = 'apuntes'").get();
      expect(sub?.["nombre"]).toBe("apuntes");
      expect(renombrado.kanbanModificadoEn).toBe(antes);
    });
  });

  describe("renombrarProyecto: decisión 63", () => {
    it("rechaza un nombre equivalente al de OTRO proyecto y no cambia nada", () => {
      crearProyecto(bd, "Mi Proyecto");
      const otro = crearProyecto(bd, "Otro");

      expect(() => renombrarProyecto(bd, otro.id, "mi-proyecto")).toThrow(ErrorProyectoDuplicado);
      expect(leerNombres(otro.id).proyecto).toBe("Otro");
      expect(leerNombres(otro.id).raiz).toBe("Otro");
    });

    it("permite cambiar solo las mayúsculas del propio nombre", () => {
      const creado = crearProyecto(bd, "notas");

      expect(renombrarProyecto(bd, creado.id, "Notas").nombre).toBe("Notas");
    });

    it("permite pasar del propio nombre a una variante equivalente", () => {
      const creado = crearProyecto(bd, "Mi Proyecto");

      expect(renombrarProyecto(bd, creado.id, "mi-proyecto").nombre).toBe("mi-proyecto");
    });

    it("permite renombrar con el mismo nombre", () => {
      const creado = crearProyecto(bd, "Igual");

      expect(() => renombrarProyecto(bd, creado.id, "Igual")).not.toThrow();
    });
  });

  describe("renombrarProyecto: datos inválidos y límites", () => {
    it("lanza ErrorProyectoNoEncontrado con un id que no existe", () => {
      expect(() => renombrarProyecto(bd, 999, "X")).toThrow(ErrorProyectoNoEncontrado);
    });

    it("lanza ErrorNombreInvalido y deja el nombre como estaba", () => {
      const creado = crearProyecto(bd, "Bueno");

      expect(() => renombrarProyecto(bd, creado.id, "///")).toThrow(ErrorNombreInvalido);
      expect(leerNombres(creado.id).proyecto).toBe("Bueno");
    });

    it("acepta 100 caracteres y rechaza 101 con ErrorProyecto", () => {
      const creado = crearProyecto(bd, "Bueno");

      expect(() => renombrarProyecto(bd, creado.id, "a".repeat(LARGO_MAXIMO_NOMBRE))).not.toThrow();
      expect(() => renombrarProyecto(bd, creado.id, "b".repeat(LARGO_MAXIMO_NOMBRE + 1))).toThrow(
        ErrorProyecto,
      );
    });

    it("si falla el cambio de la carpeta raíz, se deshace también el del proyecto", () => {
      const creado = crearProyecto(bd, "Bueno");
      bd.exec(`
        CREATE TRIGGER falla_al_renombrar_carpeta BEFORE UPDATE ON carpeta
        BEGIN SELECT RAISE(ABORT, 'error forzado por la prueba'); END;
      `);

      expect(() => renombrarProyecto(bd, creado.id, "Nuevo")).toThrow(/error forzado/);
      expect(leerNombres(creado.id).proyecto).toBe("Bueno");
      expect(bd.isTransaction).toBe(false);
    });
  });

  describe("eliminarProyecto", () => {
    it("con la confirmación exacta borra el proyecto y sus carpetas, y deja los de otros", () => {
      const mate = crearProyecto(bd, "Mate");
      crearProyecto(bd, "Física");

      eliminarProyecto(bd, mate.id, "Mate");

      expect(listarProyectos(bd).map((p) => p.nombre)).toEqual(["Física"]);
      expect(contar(bd, "carpeta")).toBe(1);
    });

    it.each(["mate", "Mate ", " Mate", "MATE", "", "Mat"])(
      "rechaza la confirmación %j y no borra nada",
      (confirmacion) => {
        const mate = crearProyecto(bd, "Mate");
        // Guarda: si alguien agrega a la lista la confirmación correcta, la prueba falla aquí.
        expect(confirmacion).not.toBe(mate.nombre);

        expect(() => eliminarProyecto(bd, mate.id, confirmacion)).toThrow(ErrorConfirmacionIncorrecta);
        expect(contar(bd, "proyecto")).toBe(1);
        expect(contar(bd, "carpeta")).toBe(1);
      },
    );

    it("rechaza una confirmación que no es texto", () => {
      const mate = crearProyecto(bd, "Mate");

      expect(() => eliminarProyecto(bd, mate.id, undefined as unknown as string)).toThrow(
        ErrorConfirmacionIncorrecta,
      );
      expect(contar(bd, "proyecto")).toBe(1);
    });

    it("lanza ErrorProyectoNoEncontrado con un id que no existe", () => {
      expect(() => eliminarProyecto(bd, 999, "X")).toThrow(ErrorProyectoNoEncontrado);
    });

    it("el nombre queda libre y el proyecto nuevo recibe otra carpeta física", () => {
      const viejo = crearProyecto(bd, "Mate");
      eliminarProyecto(bd, viejo.id, "Mate");

      const nuevo = crearProyecto(bd, "Mate");

      expect(nuevo.carpetaFisica).not.toBe(viejo.carpetaFisica);
    });
  });
});
