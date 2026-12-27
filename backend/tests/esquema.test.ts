import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import {
  crearEsquema,
  ErrorEsquema,
  LARGO_MAXIMO_NOMBRE,
  VERSION_ESQUEMA,
} from "../src/baseDeDatos/esquema.js";

/** Inserta un proyecto y devuelve su id. */
function insertarProyecto(bd: DatabaseSync, nombre: string): number {
  const resultado = bd.prepare("INSERT INTO proyecto (nombre) VALUES (?)").run(nombre);
  return Number(resultado.lastInsertRowid);
}

/** Inserta una carpeta (raíz si `padreId` es null) y devuelve su id. */
function insertarCarpeta(
  bd: DatabaseSync,
  nombre: string,
  proyectoId: number,
  padreId: number | null,
): number {
  const resultado = bd
    .prepare("INSERT INTO carpeta (nombre, carpeta_padre_id, proyecto_id) VALUES (?, ?, ?)")
    .run(nombre, padreId, proyectoId);
  return Number(resultado.lastInsertRowid);
}

/** Cuenta las filas de una tabla. */
function contar(bd: DatabaseSync, tabla: "proyecto" | "carpeta"): number {
  const fila = bd.prepare(`SELECT COUNT(*) AS total FROM ${tabla}`).get();
  return Number(fila?.["total"]);
}

describe("esquema de la base de datos", () => {
  let bd: DatabaseSync;

  beforeEach(() => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
  });

  afterEach(() => {
    bd.close();
  });

  describe("casos correctos", () => {
    it("guarda un proyecto con fecha del Kanban y sin carpeta física todavía", () => {
      const id = insertarProyecto(bd, "Mi Proyecto");
      const fila = bd.prepare("SELECT * FROM proyecto WHERE id = ?").get(id);

      expect(fila?.["nombre"]).toBe("Mi Proyecto");
      expect(fila?.["carpeta_fisica"]).toBeNull();
      expect(String(fila?.["kanban_modificado_en"])).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    });

    it("guarda una raíz (padre NULL) y una subcarpeta del mismo proyecto", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);
      const subId = insertarCarpeta(bd, "apuntes", proyectoId, raizId);

      const fila = bd.prepare("SELECT * FROM carpeta WHERE id = ?").get(subId);
      expect(fila?.["carpeta_padre_id"]).toBe(raizId);
      expect(fila?.["proyecto_id"]).toBe(proyectoId);
    });

    it("crearEsquema se puede ejecutar de nuevo sin perder datos", () => {
      insertarProyecto(bd, "P");
      crearEsquema(bd);
      expect(contar(bd, "proyecto")).toBe(1);
    });

    it("guarda la versión del esquema", () => {
      const fila = bd.prepare("PRAGMA user_version").get();
      expect(fila?.["user_version"]).toBe(VERSION_ESQUEMA);
    });
  });

  describe("proyecto: datos inválidos", () => {
    it("rechaza un nombre repetido sin distinguir mayúsculas", () => {
      insertarProyecto(bd, "Notas");
      expect(() => insertarProyecto(bd, "notas")).toThrow();
    });

    it("rechaza un nombre vacío", () => {
      expect(() => insertarProyecto(bd, "")).toThrow();
    });

    it("rechaza un nombre nulo", () => {
      expect(() => bd.prepare("INSERT INTO proyecto (nombre) VALUES (NULL)").run()).toThrow();
    });

    it("no permite cambiar carpeta_fisica una vez asignada", () => {
      const id = insertarProyecto(bd, "P");
      const cambiar = bd.prepare("UPDATE proyecto SET carpeta_fisica = ? WHERE id = ?");

      cambiar.run(`p-${id}`, id); // La primera asignación sí se permite.
      expect(() => cambiar.run("otro", id)).toThrow(/carpeta_fisica/);
    });

    it("no permite repetir la carpeta física entre proyectos", () => {
      const primero = insertarProyecto(bd, "A");
      const segundo = insertarProyecto(bd, "B");
      const asignar = bd.prepare("UPDATE proyecto SET carpeta_fisica = ? WHERE id = ?");

      asignar.run("x-1", primero);
      expect(() => asignar.run("x-1", segundo)).toThrow();
    });
  });

  describe("proyecto: casos límite", () => {
    it("acepta un nombre de exactamente 100 caracteres", () => {
      expect(() => insertarProyecto(bd, "a".repeat(LARGO_MAXIMO_NOMBRE))).not.toThrow();
    });

    it("rechaza un nombre de 101 caracteres", () => {
      expect(() => insertarProyecto(bd, "a".repeat(LARGO_MAXIMO_NOMBRE + 1))).toThrow();
    });

    it("renombrar el proyecto no cambia la carpeta física", () => {
      const id = insertarProyecto(bd, "Viejo");
      bd.prepare("UPDATE proyecto SET carpeta_fisica = ? WHERE id = ?").run(`viejo-${id}`, id);

      bd.prepare("UPDATE proyecto SET nombre = 'Nuevo' WHERE id = ?").run(id);

      const fila = bd.prepare("SELECT nombre, carpeta_fisica FROM proyecto WHERE id = ?").get(id);
      expect(fila?.["nombre"]).toBe("Nuevo");
      expect(fila?.["carpeta_fisica"]).toBe(`viejo-${id}`);
    });
  });

  describe("carpeta: datos inválidos", () => {
    it("rechaza dos carpetas con el mismo nombre en el mismo padre", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);
      insertarCarpeta(bd, "apuntes", proyectoId, raizId);

      expect(() => insertarCarpeta(bd, "apuntes", proyectoId, raizId)).toThrow();
    });

    it("rechaza una segunda carpeta raíz en el mismo proyecto, aunque tenga otro nombre", () => {
      const proyectoId = insertarProyecto(bd, "P");
      insertarCarpeta(bd, "raiz", proyectoId, null);

      expect(() => insertarCarpeta(bd, "otra-raiz", proyectoId, null)).toThrow();
    });

    it("rechaza una carpeta de un proyecto que no existe", () => {
      expect(() => insertarCarpeta(bd, "raiz", 999, null)).toThrow();
    });

    it("rechaza un padre que no existe", () => {
      const proyectoId = insertarProyecto(bd, "P");
      expect(() => insertarCarpeta(bd, "hija", proyectoId, 999)).toThrow();
    });

    it("rechaza un nombre vacío", () => {
      const proyectoId = insertarProyecto(bd, "P");
      expect(() => insertarCarpeta(bd, "", proyectoId, null)).toThrow();
    });
  });

  describe("carpeta: la subcarpeta debe ser del mismo proyecto que su padre", () => {
    it("rechaza una subcarpeta cuyo proyecto es distinto al de su carpeta padre", () => {
      const proyectoA = insertarProyecto(bd, "A");
      const proyectoB = insertarProyecto(bd, "B");
      const raizDeA = insertarCarpeta(bd, "raiz", proyectoA, null);

      // El padre es de A, pero la subcarpeta declara pertenecer a B.
      expect(() => insertarCarpeta(bd, "intrusa", proyectoB, raizDeA)).toThrow(/FOREIGN KEY/);
    });

    it("acepta una raíz con padre NULL aunque la clave compuesta incluya el proyecto", () => {
      const proyectoId = insertarProyecto(bd, "P");
      expect(() => insertarCarpeta(bd, "raiz", proyectoId, null)).not.toThrow();
    });
  });

  describe("carpeta: casos límite", () => {
    it("distingue mayúsculas: Notas y notas conviven en el mismo padre", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);

      insertarCarpeta(bd, "Notas", proyectoId, raizId);
      expect(() => insertarCarpeta(bd, "notas", proyectoId, raizId)).not.toThrow();
    });

    it("permite el mismo nombre en padres distintos", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);
      const unoId = insertarCarpeta(bd, "uno", proyectoId, raizId);
      const dosId = insertarCarpeta(bd, "dos", proyectoId, raizId);

      insertarCarpeta(bd, "apuntes", proyectoId, unoId);
      expect(() => insertarCarpeta(bd, "apuntes", proyectoId, dosId)).not.toThrow();
    });

    it("permite una raíz con el mismo nombre en proyectos distintos", () => {
      insertarCarpeta(bd, "raiz", insertarProyecto(bd, "A"), null);
      expect(() => insertarCarpeta(bd, "raiz", insertarProyecto(bd, "B"), null)).not.toThrow();
    });

    it("acepta un nombre de 100 caracteres y rechaza uno de 101", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);

      expect(() => insertarCarpeta(bd, "a".repeat(LARGO_MAXIMO_NOMBRE), proyectoId, raizId)).not.toThrow();
      expect(() => insertarCarpeta(bd, "b".repeat(LARGO_MAXIMO_NOMBRE + 1), proyectoId, raizId)).toThrow();
    });
  });

  describe("borrado en cascada", () => {
    it("borrar un proyecto elimina todas sus carpetas, pero no las de otro proyecto", () => {
      const proyectoA = insertarProyecto(bd, "A");
      const proyectoB = insertarProyecto(bd, "B");
      const raizA = insertarCarpeta(bd, "raiz", proyectoA, null);
      insertarCarpeta(bd, "hija", proyectoA, raizA);
      insertarCarpeta(bd, "raiz", proyectoB, null);

      bd.prepare("DELETE FROM proyecto WHERE id = ?").run(proyectoA);

      expect(contar(bd, "proyecto")).toBe(1);
      expect(contar(bd, "carpeta")).toBe(1);
    });

    it("borrar una carpeta elimina sus descendientes", () => {
      const proyectoId = insertarProyecto(bd, "P");
      const raizId = insertarCarpeta(bd, "raiz", proyectoId, null);
      const hijaId = insertarCarpeta(bd, "hija", proyectoId, raizId);
      insertarCarpeta(bd, "nieta", proyectoId, hijaId);

      bd.prepare("DELETE FROM carpeta WHERE id = ?").run(hijaId);

      expect(contar(bd, "carpeta")).toBe(1);
    });
  });
});

describe("versión del esquema", () => {
  it("lanza ErrorEsquema si la base es de una versión más nueva", () => {
    const bd = new DatabaseSync(RUTA_EN_MEMORIA);
    bd.exec(`PRAGMA user_version = ${VERSION_ESQUEMA + 1}`);

    expect(() => crearEsquema(bd)).toThrow(ErrorEsquema);
    bd.close();
  });
});
