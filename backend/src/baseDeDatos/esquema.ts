/**
 * Esquema de la base de datos SQLite: tablas Proyecto y Carpeta.
 *
 * Este archivo solo define y crea las tablas. No abre conexiones ni conoce la
 * ruta del archivo de la base: de eso se ocupa `conexion.ts`.
 */
import type { DatabaseSync } from "node:sqlite";
import { ejecutarEnTransaccion } from "./transaccion.js";

/** Versión actual del esquema, guardada en `PRAGMA user_version`. */
export const VERSION_ESQUEMA = 1;

/** Largo máximo (en caracteres) del nombre de un proyecto o de una carpeta. */
export const LARGO_MAXIMO_NOMBRE = 100;

/** Se lanza cuando la base no se puede preparar (por ejemplo, si es de una versión más nueva). */
export class ErrorEsquema extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorEsquema";
  }
}

/**
 * Sentencias que crean el esquema. `IF NOT EXISTS` permite ejecutarlas muchas
 * veces sin error ni pérdida de datos.
 */
const SENTENCIAS_ESQUEMA = `
  -- Proyecto: el nombre es único sin distinguir mayúsculas (NOCASE).
  -- carpeta_fisica es "nombre-id" (ver limpiarNombre). Queda vacía al insertar
  -- porque el id lo asigna la base; se completa una sola vez y ya no cambia.
  CREATE TABLE IF NOT EXISTS proyecto (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre                TEXT NOT NULL UNIQUE COLLATE NOCASE
                          CHECK (length(nombre) BETWEEN 1 AND ${LARGO_MAXIMO_NOMBRE}),
    kanban_modificado_en  TEXT NOT NULL
                          DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    carpeta_fisica        TEXT UNIQUE
  );

  -- Una vez completada, carpeta_fisica no se puede modificar (SPEC: el nombre
  -- de la carpeta física no cambia al renombrar un proyecto).
  CREATE TRIGGER IF NOT EXISTS proyecto_carpeta_fisica_fija
  BEFORE UPDATE OF carpeta_fisica ON proyecto
  WHEN OLD.carpeta_fisica IS NOT NULL
  BEGIN
    SELECT RAISE(ABORT, 'carpeta_fisica no se puede modificar una vez asignada');
  END;

  -- Carpeta: carpeta_padre_id vacío significa carpeta raíz del proyecto.
  -- El nombre distingue mayúsculas (collation BINARY, la que SQLite usa por defecto).
  -- Al borrar el proyecto o la carpeta padre se borran las carpetas hijas, solo en la base.
  --
  -- La clave foránea compuesta (carpeta_padre_id, proyecto_id) obliga a que una
  -- subcarpeta pertenezca al mismo proyecto que su carpeta padre. Para poder
  -- apuntar a (id, proyecto_id), esa pareja debe ser única (UNIQUE de abajo).
  -- Si carpeta_padre_id es NULL (carpeta raíz), SQLite no evalúa esta clave
  -- (regla MATCH SIMPLE), así que la raíz sigue siendo válida.
  CREATE TABLE IF NOT EXISTS carpeta (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre            TEXT NOT NULL
                      CHECK (length(nombre) BETWEEN 1 AND ${LARGO_MAXIMO_NOMBRE}),
    carpeta_padre_id  INTEGER,
    proyecto_id       INTEGER NOT NULL REFERENCES proyecto (id) ON DELETE CASCADE,
    UNIQUE (id, proyecto_id),
    FOREIGN KEY (carpeta_padre_id, proyecto_id)
      REFERENCES carpeta (id, proyecto_id) ON DELETE CASCADE
  );

  -- Nombre único dentro de la misma carpeta padre.
  CREATE UNIQUE INDEX IF NOT EXISTS ux_carpeta_nombre_en_padre
    ON carpeta (carpeta_padre_id, nombre)
    WHERE carpeta_padre_id IS NOT NULL;

  -- Un proyecto tiene una sola carpeta raíz. Se necesita un índice aparte porque
  -- SQLite considera distintos a todos los NULL y el índice anterior no los controla.
  CREATE UNIQUE INDEX IF NOT EXISTS ux_carpeta_raiz_por_proyecto
    ON carpeta (proyecto_id)
    WHERE carpeta_padre_id IS NULL;

  -- Acelera listar todas las carpetas de un proyecto (para armar el árbol).
  CREATE INDEX IF NOT EXISTS ix_carpeta_proyecto ON carpeta (proyecto_id);
`;

/** Convierte el valor devuelto por `PRAGMA user_version` en un número. */
function leerVersionActual(baseDeDatos: DatabaseSync): number {
  const fila = baseDeDatos.prepare("PRAGMA user_version").get();
  const version = fila?.["user_version"];
  if (typeof version !== "number") {
    throw new ErrorEsquema("No se pudo leer la versión del esquema de la base de datos.");
  }
  return version;
}

/**
 * Crea las tablas si no existen y registra la versión del esquema.
 *
 * Todo ocurre dentro de una transacción: si algo falla, no queda ninguna tabla
 * a medio crear.
 *
 * @param baseDeDatos Conexión abierta (en memoria o a un archivo).
 * @throws {ErrorEsquema} Si la base pertenece a una versión más nueva de la app,
 *   o si falla la creación de las tablas.
 */
export function crearEsquema(baseDeDatos: DatabaseSync): void {
  const versionActual = leerVersionActual(baseDeDatos);
  if (versionActual > VERSION_ESQUEMA) {
    throw new ErrorEsquema(
      `La base de datos es de una versión más nueva (${versionActual}) que la que entiende esta app (${VERSION_ESQUEMA}).`,
    );
  }

  try {
    ejecutarEnTransaccion(baseDeDatos, () => {
      baseDeDatos.exec(SENTENCIAS_ESQUEMA);
      baseDeDatos.exec(`PRAGMA user_version = ${VERSION_ESQUEMA}`);
    });
  } catch (error) {
    throw new ErrorEsquema(
      `No se pudo crear el esquema de la base de datos: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
