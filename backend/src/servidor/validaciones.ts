/**
 * Validaciones de lo que llega en una petición: el `:id` de la dirección y los
 * campos del cuerpo JSON.
 *
 * Todo lo que llega de fuera se trata como desconocido: TypeScript no puede
 * garantizar su tipo en tiempo de ejecución. Si algo no sirve, se lanza un
 * {@link ErrorHttp} con código 400, y el servidor lo traduce a la respuesta.
 */
import { ErrorHttp } from "./respuestas.js";

/** Un id válido: dígitos, sin ceros a la izquierda, sin signo ni decimales. */
const FORMATO_ID = /^[1-9]\d*$/;

/**
 * Convierte el `:id` de la dirección en un número.
 *
 * Es estricto a propósito: `"007"`, `"1.5"`, `"1e3"`, `"-1"` o `" 7"` se
 * rechazan en lugar de interpretarse, y también los números mayores que el
 * mayor entero seguro de JavaScript, que perderían precisión.
 *
 * @param texto Valor de `req.params.id` (puede no ser texto si la ruta está mal armada).
 * @throws {ErrorHttp} 400 `ID_INVALIDO` si no es un id válido.
 */
export function leerId(texto: string): number {
  if (typeof texto === "string" && FORMATO_ID.test(texto)) {
    const id = Number(texto);
    if (Number.isSafeInteger(id)) {
      return id;
    }
  }
  throw new ErrorHttp(400, "ID_INVALIDO", "El id del proyecto debe ser un número entero positivo.");
}

/**
 * Lee un campo de texto del cuerpo JSON de la petición.
 *
 * Devuelve el texto tal cual, sin recortarlo: si sirve como nombre o como
 * confirmación lo decide quien lo usa.
 *
 * @param cuerpo Valor de `req.body`. Es `undefined` si la petición no trajo JSON.
 * @param campo Nombre del campo a leer.
 * @throws {ErrorHttp} 400 `CUERPO_INVALIDO` si el cuerpo no es un objeto JSON,
 *   o 400 `CAMPO_INVALIDO` si el campo falta o no es texto.
 */
export function leerTextoDelCuerpo(cuerpo: unknown, campo: string): string {
  if (typeof cuerpo !== "object" || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorHttp(400, "CUERPO_INVALIDO", "El cuerpo de la petición debe ser un objeto JSON.");
  }
  const valor = (cuerpo as Record<string, unknown>)[campo];
  if (typeof valor !== "string") {
    throw new ErrorHttp(400, "CAMPO_INVALIDO", `El campo "${campo}" es obligatorio y debe ser un texto.`);
  }
  return valor;
}
