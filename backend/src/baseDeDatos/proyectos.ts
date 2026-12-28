/**
 * Operaciones sobre la tabla Proyecto. Por ahora, solo crear.
 *
 * Todo ocurre en la base de datos: este archivo no crea ni toca carpetas del
 * disco. Crear la carpeta física en `biblioteca/` es tarea de otro paso.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorNombreInvalido, limpiarNombre } from "../utilidades/limpiarNombre.js";
import { LARGO_MAXIMO_NOMBRE } from "./esquema.js";
import { ejecutarEnTransaccion } from "./transaccion.js";

/** Se lanza cuando un proyecto no se puede crear por una regla de negocio (nombre repetido o muy largo). */
export class ErrorProyecto extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorProyecto";
  }
}

/** Datos de un proyecto recién creado. */
export interface ProyectoCreado {
  id: number;
  /** Nombre tal como lo escribió el usuario (sin espacios en los extremos). */
  nombre: string;
  /** Nombre de la carpeta física dentro de `biblioteca/`: `nombre-limpio-id`. */
  carpetaFisica: string;
  /** Id de la carpeta raíz, que se crea junto con el proyecto. */
  carpetaRaizId: number;
}

/** Indica si el error es por un nombre de proyecto repetido (restricción UNIQUE). */
function esNombreRepetido(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed: proyecto.nombre");
}

/**
 * Busca un proyecto cuyo nombre, una vez limpio, sea igual a `nombreLimpio`.
 *
 * Es la segunda defensa de la decisión 63: `COLLATE NOCASE` en la base solo
 * iguala A–Z, y `limpiarNombre` además iguala tildes, `Ñ`, espacios y símbolos
 * (`Año`, `ano` y `ANO` son el mismo nombre; `Mi Proyecto` y `mi-proyecto` también).
 * Se recorren todos los proyectos porque la app es de un solo usuario y tiene pocos.
 *
 * @returns El nombre del proyecto existente, o `undefined` si no hay ninguno equivalente.
 */
function buscarNombreEquivalente(baseDeDatos: DatabaseSync, nombreLimpio: string): string | undefined {
  const filas = baseDeDatos.prepare("SELECT nombre FROM proyecto").all();
  for (const fila of filas) {
    const existente = String(fila["nombre"]);
    try {
      if (limpiarNombre(existente) === nombreLimpio) {
        return existente;
      }
    } catch (error) {
      // Un nombre guardado que no se puede limpiar no puede chocar con uno válido.
      if (!(error instanceof ErrorNombreInvalido)) {
        throw error;
      }
    }
  }
  return undefined;
}

/**
 * Crea un proyecto en una sola transacción:
 * 1. Valida el nombre y comprueba que ningún proyecto tenga un nombre equivalente.
 * 2. Inserta el proyecto.
 * 3. Completa `carpeta_fisica` con `nombre-id` (el id solo existe después de insertar).
 * 4. Crea la carpeta raíz, con el mismo nombre que el proyecto.
 *
 * Si algún paso falla no queda nada guardado. No toca el disco.
 *
 * @param baseDeDatos Conexión abierta.
 * @param nombre Nombre escrito por el usuario.
 * @returns Los datos del proyecto creado.
 * @throws {ErrorNombreInvalido} Si el nombre no deja caracteres válidos para una carpeta.
 * @throws {ErrorProyecto} Si el nombre supera {@link LARGO_MAXIMO_NOMBRE} caracteres o ya existe
 *   un proyecto con un nombre equivalente (decisión 63).
 */
export function crearProyecto(baseDeDatos: DatabaseSync, nombre: string): ProyectoCreado {
  // Primero se valida con limpiarNombre, que también rechaza lo que no es texto.
  const nombreLimpio = limpiarNombre(nombre);
  const nombreProyecto = nombre.trim();

  if (nombreProyecto.length > LARGO_MAXIMO_NOMBRE) {
    throw new ErrorProyecto(`El nombre del proyecto no puede superar ${LARGO_MAXIMO_NOMBRE} caracteres.`);
  }

  try {
    return ejecutarEnTransaccion(baseDeDatos, () => {
      const equivalente = buscarNombreEquivalente(baseDeDatos, nombreLimpio);
      if (equivalente !== undefined) {
        throw new ErrorProyecto(
          `Ya existe un proyecto con un nombre equivalente: "${equivalente}". ` +
            `"${nombreProyecto}" daría la misma carpeta.`,
        );
      }

      const id = Number(
        baseDeDatos.prepare("INSERT INTO proyecto (nombre) VALUES (?)").run(nombreProyecto).lastInsertRowid,
      );
      const carpetaFisica = `${nombreLimpio}-${id}`;
      baseDeDatos.prepare("UPDATE proyecto SET carpeta_fisica = ? WHERE id = ?").run(carpetaFisica, id);

      const carpetaRaizId = Number(
        baseDeDatos
          .prepare("INSERT INTO carpeta (nombre, carpeta_padre_id, proyecto_id) VALUES (?, NULL, ?)")
          .run(nombreProyecto, id).lastInsertRowid,
      );
      return { id, nombre: nombreProyecto, carpetaFisica, carpetaRaizId };
    });
  } catch (error) {
    if (esNombreRepetido(error)) {
      throw new ErrorProyecto(`Ya existe un proyecto llamado "${nombreProyecto}".`);
    }
    throw error;
  }
}
