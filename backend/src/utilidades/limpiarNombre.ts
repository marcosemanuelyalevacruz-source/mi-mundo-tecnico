/**
 * Limpieza del nombre de un proyecto para usarlo como carpeta física.
 *
 * La carpeta física de cada proyecto se llama `nombre-id` dentro de
 * `biblioteca/` (decisión 29 de docs/DECISIONES.md). Esta función produce la
 * parte `nombre`; el sufijo `-id` lo agrega quien crea la carpeta.
 */

/** Largo máximo del nombre de una carpeta en Linux (NAME_MAX, en bytes). */
export const LARGO_MAXIMO_CARPETA = 255;

/**
 * Lugar reservado para el sufijo `-id`: un guion más el id más largo posible
 * en SQLite (9223372036854775807, 19 dígitos).
 */
export const LARGO_RESERVADO_SUFIJO = 1 + 19;

/** Largo máximo del nombre limpio, para que `nombre-id` nunca supere el límite. */
export const LARGO_MAXIMO_NOMBRE_LIMPIO = LARGO_MAXIMO_CARPETA - LARGO_RESERVADO_SUFIJO;

/** Se lanza cuando un nombre no deja ningún carácter válido después de limpiarlo. */
export class ErrorNombreInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorNombreInvalido";
  }
}

/** Quita los guiones del principio y del final de un texto. */
function quitarGuionesDeLosExtremos(texto: string): string {
  return texto.replace(/^-+|-+$/g, "");
}

/**
 * Quita los guiones de los extremos y recorta el texto al largo máximo.
 *
 * Se quitan los guiones antes de recortar para que los del principio no gasten
 * largo, y otra vez después porque el recorte puede dejar un guion al final.
 */
function recortarSinGuiones(texto: string): string {
  const sinGuiones = quitarGuionesDeLosExtremos(texto);
  return quitarGuionesDeLosExtremos(sinGuiones.slice(0, LARGO_MAXIMO_NOMBRE_LIMPIO));
}

/**
 * Convierte el nombre de un proyecto en un nombre de carpeta seguro.
 *
 * Pasos:
 * 1. Quita tildes y diacríticos (`á` → `a`, `ñ` → `n`).
 * 2. Pasa todo a minúsculas.
 * 3. Reemplaza por un solo `-` cada grupo de caracteres que no sean `a-z`,
 *    `0-9` o `_`. Así desaparecen `/`, `\`, `.` (y por lo tanto `..`) y espacios.
 * 4. Quita los guiones de los extremos.
 * 5. Recorta a {@link LARGO_MAXIMO_NOMBRE_LIMPIO} caracteres.
 *
 * El resultado solo contiene caracteres ASCII, así que cada carácter ocupa un
 * byte y el largo en caracteres coincide con el largo en bytes.
 *
 * @param nombre Nombre escrito por el usuario.
 * @returns Nombre limpio, por ejemplo `"mi-proyecto-ano-2026"`.
 * @throws {ErrorNombreInvalido} Si `nombre` no es texto o si no queda ningún carácter válido.
 */
export function limpiarNombre(nombre: string): string {
  // Defensa ante datos que llegan de fuera (por ejemplo, desde el servidor),
  // donde TypeScript no puede garantizar el tipo.
  if (typeof nombre !== "string") {
    throw new ErrorNombreInvalido("El nombre del proyecto debe ser un texto.");
  }

  const sinTildes = nombre.normalize("NFD").replace(/\p{M}/gu, "");
  const conGuiones = sinTildes.toLowerCase().replace(/[^a-z0-9_]+/g, "-");
  const limpio = recortarSinGuiones(conGuiones);

  if (limpio === "") {
    throw new ErrorNombreInvalido(
      `El nombre "${nombre}" no tiene letras ni números que se puedan usar como carpeta.`,
    );
  }
  return limpio;
}
