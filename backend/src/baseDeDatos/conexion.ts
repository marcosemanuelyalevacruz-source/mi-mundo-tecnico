/**
 * Conexión a la base de datos SQLite.
 *
 * Es el único archivo que abre la base y conoce dónde está. Si algún día se
 * cambia `node:sqlite` por otro paquete, solo habría que tocar este archivo.
 */
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { crearEsquema } from "./esquema.js";

/** Nombre de la base de datos en memoria (se usa en las pruebas). */
export const RUTA_EN_MEMORIA = ":memory:";

/** Carpeta de la app dentro del directorio personal del usuario. */
const NOMBRE_CARPETA_APP = "MiMundoTecnico";

/** Carpetas de la app donde la base de datos NO puede estar. */
const CARPETAS_PROHIBIDAS = ["entrada", "biblioteca"] as const;

/** Se lanza cuando la base no se puede abrir o la ruta configurada no es válida. */
export class ErrorConexion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConexion";
  }
}

/** Carpeta de la app, por ejemplo `/home/ana/MiMundoTecnico`. */
function carpetaDeLaApp(): string {
  return join(homedir(), NOMBRE_CARPETA_APP);
}

/** Indica si `ruta` es `carpeta` o está dentro de ella. */
function estaDentroDe(ruta: string, carpeta: string): boolean {
  const relativa = relative(carpeta, ruta);
  return relativa === "" || (!relativa.startsWith("..") && !isAbsolute(relativa));
}

/**
 * Decide dónde queda el archivo de la base de datos.
 *
 * Por defecto: `~/MiMundoTecnico/datos/mi-mundo.db`. Se puede cambiar con la
 * variable de entorno `RUTA_BASE_DATOS`, que debe ser una ruta absoluta y no
 * puede estar dentro de `entrada/` ni de `biblioteca/`: el agente lee
 * `entrada/` y `biblioteca/` guarda archivos importados, y la base no debe
 * mezclarse con ellos.
 *
 * @param entorno Variables de entorno (por defecto las del proceso; se recibe
 *   como parámetro para poder probar la función).
 * @throws {ErrorConexion} Si la ruta configurada es relativa o está en una carpeta prohibida.
 */
export function obtenerRutaBaseDatos(entorno: NodeJS.ProcessEnv = process.env): string {
  const configurada = entorno["RUTA_BASE_DATOS"]?.trim();
  if (configurada === undefined || configurada === "") {
    return join(carpetaDeLaApp(), "datos", "mi-mundo.db");
  }

  if (!isAbsolute(configurada)) {
    throw new ErrorConexion(`RUTA_BASE_DATOS debe ser una ruta absoluta, pero es "${configurada}".`);
  }

  // resolve() elimina los "." y ".." para que no se pueda esquivar la comprobación.
  const ruta = resolve(configurada);
  for (const carpeta of CARPETAS_PROHIBIDAS) {
    if (estaDentroDe(ruta, join(carpetaDeLaApp(), carpeta))) {
      throw new ErrorConexion(`RUTA_BASE_DATOS no puede estar dentro de ${carpeta}/.`);
    }
  }
  return ruta;
}

/** Comprueba que SQLite está haciendo cumplir las claves foráneas. */
function comprobarClavesForaneas(baseDeDatos: DatabaseSync): void {
  const fila = baseDeDatos.prepare("PRAGMA foreign_keys").get();
  if (fila?.["foreign_keys"] !== 1) {
    throw new ErrorConexion("Las claves foráneas (foreign_keys) no están activadas.");
  }
}

/**
 * Abre la base de datos, activa las claves foráneas y crea las tablas si faltan.
 *
 * Si el archivo no existe, lo crea (y también su carpeta). El llamador debe
 * cerrar la conexión con `close()` cuando termine.
 *
 * @param ruta Ruta del archivo, o {@link RUTA_EN_MEMORIA}. Por defecto, la de {@link obtenerRutaBaseDatos}.
 * @throws {ErrorConexion} Si no se puede crear la carpeta, abrir el archivo o activar las claves foráneas.
 * @throws {ErrorEsquema} Si las tablas no se pueden crear.
 */
export function abrirBaseDeDatos(ruta: string = obtenerRutaBaseDatos()): DatabaseSync {
  let baseDeDatos: DatabaseSync;
  try {
    if (ruta !== RUTA_EN_MEMORIA) {
      mkdirSync(dirname(ruta), { recursive: true });
    }
    // node:sqlite las activa por defecto; se pide de forma explícita para que
    // el código no dependa de ese valor por defecto.
    baseDeDatos = new DatabaseSync(ruta, { enableForeignKeyConstraints: true });
  } catch (error) {
    throw new ErrorConexion(
      `No se pudo abrir la base de datos en "${ruta}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    comprobarClavesForaneas(baseDeDatos);
    crearEsquema(baseDeDatos);
  } catch (error) {
    // No dejar la conexión abierta si algo falló al prepararla.
    baseDeDatos.close();
    throw error;
  }
  return baseDeDatos;
}
