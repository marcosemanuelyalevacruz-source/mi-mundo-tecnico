import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  abrirBaseDeDatos,
  ErrorConexion,
  obtenerRutaBaseDatos,
  RUTA_EN_MEMORIA,
} from "../src/baseDeDatos/conexion.js";
import { ErrorEsquema, VERSION_ESQUEMA } from "../src/baseDeDatos/esquema.js";

describe("abrirBaseDeDatos", () => {
  describe("claves foráneas", () => {
    it("deja foreign_keys activado en la conexión", () => {
      const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);

      const fila = bd.prepare("PRAGMA foreign_keys").get();
      expect(fila?.["foreign_keys"]).toBe(1);
      bd.close();
    });

    it("las hace cumplir: una carpeta de un proyecto inexistente se rechaza", () => {
      const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);

      expect(() =>
        bd.prepare("INSERT INTO carpeta (nombre, proyecto_id) VALUES ('raiz', 999)").run(),
      ).toThrow(/FOREIGN KEY/);
      bd.close();
    });
  });

  describe("con un archivo en disco", () => {
    let carpetaTemporal: string;

    beforeEach(() => {
      carpetaTemporal = mkdtempSync(join(tmpdir(), "mi-mundo-prueba-"));
    });

    afterEach(() => {
      rmSync(carpetaTemporal, { recursive: true, force: true });
    });

    it("conserva los datos al cerrar y volver a abrir la base", () => {
      const ruta = join(carpetaTemporal, "mi-mundo.db");

      const primera = abrirBaseDeDatos(ruta);
      primera.prepare("INSERT INTO proyecto (nombre) VALUES ('Persistente')").run();
      primera.close();

      const segunda = abrirBaseDeDatos(ruta);
      const fila = segunda.prepare("SELECT nombre FROM proyecto").get();
      expect(fila?.["nombre"]).toBe("Persistente");
      segunda.close();
    });

    it("crea la carpeta que contiene al archivo si no existe", () => {
      const ruta = join(carpetaTemporal, "datos", "anidada", "mi-mundo.db");

      abrirBaseDeDatos(ruta).close();

      expect(existsSync(ruta)).toBe(true);
    });

    it("lanza ErrorConexion si no puede crear la carpeta", () => {
      // "/proc" no permite crear carpetas: simula un disco sin permisos.
      expect(() => abrirBaseDeDatos("/proc/no-se-puede/mi-mundo.db")).toThrow(ErrorConexion);
    });

    it("lanza ErrorEsquema si el archivo es de una versión más nueva", () => {
      const ruta = join(carpetaTemporal, "nueva.db");
      const externa = new DatabaseSync(ruta);
      externa.exec(`PRAGMA user_version = ${VERSION_ESQUEMA + 1}`);
      externa.close();

      expect(() => abrirBaseDeDatos(ruta)).toThrow(ErrorEsquema);
    });
  });
});

describe("obtenerRutaBaseDatos", () => {
  const carpetaApp = join(homedir(), "MiMundoTecnico");

  describe("casos correctos", () => {
    it("por defecto usa ~/MiMundoTecnico/datos/mi-mundo.db", () => {
      expect(obtenerRutaBaseDatos({})).toBe(join(carpetaApp, "datos", "mi-mundo.db"));
    });

    it("usa RUTA_BASE_DATOS si es absoluta", () => {
      expect(obtenerRutaBaseDatos({ RUTA_BASE_DATOS: "/var/tmp/otra.db" })).toBe("/var/tmp/otra.db");
    });

    it("ignora RUTA_BASE_DATOS si está vacía o solo tiene espacios", () => {
      const porDefecto = join(carpetaApp, "datos", "mi-mundo.db");
      expect(obtenerRutaBaseDatos({ RUTA_BASE_DATOS: "" })).toBe(porDefecto);
      expect(obtenerRutaBaseDatos({ RUTA_BASE_DATOS: "   " })).toBe(porDefecto);
    });
  });

  describe("datos inválidos", () => {
    it("rechaza una ruta relativa", () => {
      expect(() => obtenerRutaBaseDatos({ RUTA_BASE_DATOS: "datos/mi-mundo.db" })).toThrow(ErrorConexion);
    });

    it("rechaza una ruta dentro de entrada/", () => {
      const ruta = join(carpetaApp, "entrada", "mi-mundo.db");
      expect(() => obtenerRutaBaseDatos({ RUTA_BASE_DATOS: ruta })).toThrow(/entrada/);
    });

    it("rechaza una ruta dentro de biblioteca/, incluso en una subcarpeta", () => {
      const ruta = join(carpetaApp, "biblioteca", "proyecto-1", "mi-mundo.db");
      expect(() => obtenerRutaBaseDatos({ RUTA_BASE_DATOS: ruta })).toThrow(/biblioteca/);
    });

    it("rechaza el intento de esquivar la regla con ..", () => {
      // Se arma a mano (join() eliminaría los "..") para que la ruta los conserve.
      const conPuntos = `${carpetaApp}/datos/../entrada/mi-mundo.db`;
      expect(() => obtenerRutaBaseDatos({ RUTA_BASE_DATOS: conPuntos })).toThrow(/entrada/);
    });
  });

  describe("casos límite", () => {
    it("acepta una carpeta que solo empieza igual, como entrada-vieja/", () => {
      const ruta = join(carpetaApp, "entrada-vieja", "mi-mundo.db");
      expect(obtenerRutaBaseDatos({ RUTA_BASE_DATOS: ruta })).toBe(ruta);
    });

    it("acepta la carpeta datos/ dentro de la app", () => {
      const ruta = join(carpetaApp, "datos", "otra.db");
      expect(obtenerRutaBaseDatos({ RUTA_BASE_DATOS: ruta })).toBe(ruta);
    });
  });
});
