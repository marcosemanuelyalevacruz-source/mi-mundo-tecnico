/**
 * Operaciones sobre la tabla Proyecto: crear, listar, renombrar y eliminar.
 *
 * Todo ocurre en la base de datos: este archivo no crea, renombra ni borra
 * carpetas del disco (decisiones 6 y 30). Crear la carpeta física en
 * `biblioteca/` es tarea de otro paso.
 */
import type { DatabaseSync } from "node:sqlite";
import { ErrorNombreInvalido, limpiarNombre } from "../utilidades/limpiarNombre.js";
import { LARGO_MAXIMO_NOMBRE } from "./esquema.js";
import { ejecutarEnTransaccion } from "./transaccion.js";

/**
 * Error de regla de negocio de un proyecto. La clase base cubre los datos
 * inválidos (por ejemplo, un nombre muy largo); las subclases cubren casos
 * que el servidor traduce a otros códigos HTTP.
 */
export class ErrorProyecto extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorProyecto";
  }
}

/** El nombre ya lo usa otro proyecto, o uno equivalente (decisión 63). */
export class ErrorProyectoDuplicado extends ErrorProyecto {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorProyectoDuplicado";
  }
}

/** No existe un proyecto con el id pedido. */
export class ErrorProyectoNoEncontrado extends ErrorProyecto {
  constructor(id: number) {
    super(`No existe un proyecto con id ${id}.`);
    this.name = "ErrorProyectoNoEncontrado";
  }
}

/** El texto de confirmación para eliminar no coincide con el nombre del proyecto. */
export class ErrorConfirmacionIncorrecta extends ErrorProyecto {
  constructor() {
    super("La confirmación no coincide con el nombre del proyecto. No se eliminó nada.");
    this.name = "ErrorConfirmacionIncorrecta";
  }
}

/** Datos de un proyecto tal como se muestran en la lista. */
export interface Proyecto {
  id: number;
  /** Nombre tal como lo escribió el usuario. */
  nombre: string;
  /** Fecha y hora (ISO 8601) de la última modificación del Kanban. */
  kanbanModificadoEn: string;
}

/**
 * Datos de un proyecto recién creado: los de {@link Proyecto} más los internos
 * (carpeta física y raíz). El `nombre` no lleva espacios en los extremos.
 */
export interface ProyectoCreado extends Proyecto {
  /** Nombre de la carpeta física dentro de `biblioteca/`: `nombre-limpio-id`. */
  carpetaFisica: string;
  /** Id de la carpeta raíz, que se crea junto con el proyecto. */
  carpetaRaizId: number;
}

/** Nombre ya validado, en sus dos formas. */
interface NombreValidado {
  /** Para guardar y mostrar: el texto del usuario sin espacios en los extremos. */
  nombreProyecto: string;
  /** Para comparar y armar la carpeta física (resultado de `limpiarNombre`). */
  nombreLimpio: string;
}

/**
 * Valida el nombre de un proyecto (al crear y al renombrar).
 *
 * @throws {ErrorNombreInvalido} Si no es texto o no deja caracteres válidos para una carpeta.
 * @throws {ErrorProyecto} Si supera {@link LARGO_MAXIMO_NOMBRE} caracteres.
 */
function validarNombre(nombre: string): NombreValidado {
  // limpiarNombre va primero porque también rechaza lo que no es texto.
  const nombreLimpio = limpiarNombre(nombre);
  const nombreProyecto = nombre.trim();

  if (nombreProyecto.length > LARGO_MAXIMO_NOMBRE) {
    throw new ErrorProyecto(`El nombre del proyecto no puede superar ${LARGO_MAXIMO_NOMBRE} caracteres.`);
  }
  return { nombreProyecto, nombreLimpio };
}

/** Indica si el error es por un nombre de proyecto repetido (restricción UNIQUE). */
function esNombreRepetido(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed: proyecto.nombre");
}

/**
 * Ejecuta `operaciones` en una transacción y traduce el error de la restricción
 * UNIQUE de la base a un {@link ErrorProyectoDuplicado} con un mensaje claro.
 */
function ejecutarConNombreUnico<T>(baseDeDatos: DatabaseSync, nombreProyecto: string, operaciones: () => T): T {
  try {
    return ejecutarEnTransaccion(baseDeDatos, operaciones);
  } catch (error) {
    if (esNombreRepetido(error)) {
      throw new ErrorProyectoDuplicado(`Ya existe un proyecto llamado "${nombreProyecto}".`);
    }
    throw error;
  }
}

/**
 * Busca un proyecto cuyo nombre, una vez limpio, sea igual a `nombreLimpio`.
 *
 * Es la segunda defensa de la decisión 63: `COLLATE NOCASE` en la base solo
 * iguala A–Z, y `limpiarNombre` además iguala tildes, `Ñ`, espacios y símbolos
 * (`Año`, `ano` y `ANO` son el mismo nombre; `Mi Proyecto` y `mi-proyecto` también).
 * Se recorren todos los proyectos porque la app es de un solo usuario y tiene pocos.
 *
 * @param idAExcluir Proyecto que no cuenta como choque (el que se está renombrando).
 * @returns El nombre del proyecto existente, o `undefined` si no hay ninguno equivalente.
 */
function buscarNombreEquivalente(
  baseDeDatos: DatabaseSync,
  nombreLimpio: string,
  idAExcluir?: number,
): string | undefined {
  const filas = baseDeDatos.prepare("SELECT id, nombre FROM proyecto").all();
  for (const fila of filas) {
    if (Number(fila["id"]) === idAExcluir) {
      continue;
    }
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

/** Lanza {@link ErrorProyectoDuplicado} si otro proyecto tiene un nombre equivalente. */
function exigirNombreLibre(
  baseDeDatos: DatabaseSync,
  { nombreProyecto, nombreLimpio }: NombreValidado,
  idAExcluir?: number,
): void {
  const equivalente = buscarNombreEquivalente(baseDeDatos, nombreLimpio, idAExcluir);
  if (equivalente !== undefined) {
    throw new ErrorProyectoDuplicado(
      `Ya existe un proyecto con un nombre equivalente: "${equivalente}". ` +
        `"${nombreProyecto}" daría la misma carpeta.`,
    );
  }
}

/** Convierte una fila de la tabla en un {@link Proyecto}. */
function filaAProyecto(fila: Record<string, unknown>): Proyecto {
  return {
    id: Number(fila["id"]),
    nombre: String(fila["nombre"]),
    kanbanModificadoEn: String(fila["kanban_modificado_en"]),
  };
}

/**
 * Busca un proyecto por id.
 *
 * @throws {ErrorProyectoNoEncontrado} Si no existe.
 */
function buscarProyecto(baseDeDatos: DatabaseSync, id: number): Proyecto {
  const fila = baseDeDatos.prepare("SELECT id, nombre, kanban_modificado_en FROM proyecto WHERE id = ?").get(id);
  if (fila === undefined) {
    throw new ErrorProyectoNoEncontrado(id);
  }
  return filaAProyecto(fila);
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
 * @throws {ErrorProyecto} Si el nombre supera {@link LARGO_MAXIMO_NOMBRE} caracteres.
 * @throws {ErrorProyectoDuplicado} Si ya existe un proyecto con un nombre equivalente (decisión 63).
 */
export function crearProyecto(baseDeDatos: DatabaseSync, nombre: string): ProyectoCreado {
  const nombreValidado = validarNombre(nombre);
  const { nombreProyecto, nombreLimpio } = nombreValidado;

  return ejecutarConNombreUnico(baseDeDatos, nombreProyecto, () => {
    exigirNombreLibre(baseDeDatos, nombreValidado);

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
    // La fecha del Kanban la pone la base por defecto; se lee para devolverla igual a la guardada.
    return { ...buscarProyecto(baseDeDatos, id), carpetaFisica, carpetaRaizId };
  });
}

/**
 * Lista todos los proyectos, ordenados por nombre sin distinguir mayúsculas.
 *
 * @param baseDeDatos Conexión abierta.
 */
export function listarProyectos(baseDeDatos: DatabaseSync): Proyecto[] {
  const filas = baseDeDatos
    .prepare("SELECT id, nombre, kanban_modificado_en FROM proyecto ORDER BY nombre COLLATE NOCASE, id")
    .all();
  return filas.map(filaAProyecto);
}

/**
 * Cambia el nombre de un proyecto y el de su carpeta raíz, en una sola transacción.
 *
 * No toca `carpeta_fisica` (decisión 30; además un trigger de la base lo impide)
 * ni el disco. Aplica la misma comprobación de la decisión 63 que `crearProyecto`,
 * sin contar al propio proyecto: cambiar solo las mayúsculas de su nombre se permite.
 *
 * @param baseDeDatos Conexión abierta.
 * @param id Id del proyecto.
 * @param nombre Nombre nuevo, escrito por el usuario.
 * @returns El proyecto con el nombre nuevo.
 * @throws {ErrorProyectoNoEncontrado} Si no existe el proyecto.
 * @throws {ErrorNombreInvalido} Si el nombre no deja caracteres válidos para una carpeta.
 * @throws {ErrorProyecto} Si el nombre supera {@link LARGO_MAXIMO_NOMBRE} caracteres.
 * @throws {ErrorProyectoDuplicado} Si otro proyecto tiene un nombre equivalente.
 */
export function renombrarProyecto(baseDeDatos: DatabaseSync, id: number, nombre: string): Proyecto {
  const nombreValidado = validarNombre(nombre);
  const { nombreProyecto } = nombreValidado;

  return ejecutarConNombreUnico(baseDeDatos, nombreProyecto, () => {
    buscarProyecto(baseDeDatos, id);
    exigirNombreLibre(baseDeDatos, nombreValidado, id);

    baseDeDatos.prepare("UPDATE proyecto SET nombre = ? WHERE id = ?").run(nombreProyecto, id);
    baseDeDatos
      .prepare("UPDATE carpeta SET nombre = ? WHERE proyecto_id = ? AND carpeta_padre_id IS NULL")
      .run(nombreProyecto, id);

    return buscarProyecto(baseDeDatos, id);
  });
}

/**
 * Elimina un proyecto de la base de datos, junto con sus carpetas (cascada).
 *
 * Exige escribir el nombre exacto del proyecto: distingue mayúsculas y tildes y
 * no recorta espacios. No toca ningún archivo del disco (decisión 6).
 *
 * @param baseDeDatos Conexión abierta.
 * @param id Id del proyecto.
 * @param confirmacion Texto escrito por el usuario; debe ser igual al nombre.
 * @throws {ErrorProyectoNoEncontrado} Si no existe el proyecto.
 * @throws {ErrorConfirmacionIncorrecta} Si `confirmacion` no es texto o no es igual al nombre.
 */
export function eliminarProyecto(baseDeDatos: DatabaseSync, id: number, confirmacion: string): void {
  ejecutarEnTransaccion(baseDeDatos, () => {
    const proyecto = buscarProyecto(baseDeDatos, id);
    // La comparación estricta también rechaza lo que no sea texto (por ejemplo, undefined).
    if (confirmacion !== proyecto.nombre) {
      throw new ErrorConfirmacionIncorrecta();
    }
    baseDeDatos.prepare("DELETE FROM proyecto WHERE id = ?").run(id);
  });
}
