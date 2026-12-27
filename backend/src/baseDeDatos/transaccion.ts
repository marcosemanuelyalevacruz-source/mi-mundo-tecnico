/**
 * Ayuda para agrupar varias operaciones de la base en una sola transacción.
 */
import type { DatabaseSync } from "node:sqlite";

/**
 * Ejecuta `operaciones` dentro de una transacción: o se guarda todo, o no se
 * guarda nada.
 *
 * Si `operaciones` lanza un error, se deshacen todos los cambios (`ROLLBACK`)
 * y el mismo error se vuelve a lanzar para que lo trate quien llamó.
 * No se pueden anidar: SQLite falla si ya hay una transacción abierta.
 *
 * @param baseDeDatos Conexión abierta.
 * @param operaciones Función que hace las lecturas y escrituras.
 * @returns Lo que devuelva `operaciones`.
 */
export function ejecutarEnTransaccion<T>(baseDeDatos: DatabaseSync, operaciones: () => T): T {
  baseDeDatos.exec("BEGIN");
  try {
    const resultado = operaciones();
    baseDeDatos.exec("COMMIT");
    return resultado;
  } catch (error) {
    baseDeDatos.exec("ROLLBACK");
    throw error;
  }
}
