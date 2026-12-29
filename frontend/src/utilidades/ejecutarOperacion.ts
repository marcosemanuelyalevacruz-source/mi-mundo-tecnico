/**
 * Convierte una operación asíncrona (una llamada a la API) en un resultado
 * que nunca lanza error: o salió bien, o trae el {@link ErrorApi}.
 *
 * Así los componentes preguntan "¿salió bien?" con un `if` y no necesitan
 * `try/catch`. Es lógica sin React, por eso se prueba sin navegador simulado.
 */
import { CODIGO_ERROR_DESCONOCIDO, ErrorApi, ESTADO_SIN_RESPUESTA } from "../api/clienteApi";

/** Mensaje para un fallo que no debería ocurrir (un error de programación, no del servidor). */
const MENSAJE_FALLO_INESPERADO = "Ocurrió un error inesperado en la aplicación.";

/** Resultado de una operación: salió bien (con su valor) o falló (con su error). */
export type ResultadoOperacion<T> = { exito: true; valor: T } | { exito: false; error: ErrorApi };

/**
 * Ejecuta `operacion` y devuelve su resultado sin lanzar nunca.
 *
 * `clienteApi.ts` falla siempre con {@link ErrorApi}. Si llegara otro tipo de
 * error sería un bug: se anota en la consola del navegador (para poder
 * encontrarlo) y al usuario se le muestra un mensaje genérico.
 *
 * @param operacion Función que hace la llamada, por ejemplo `() => crearProyecto("Mate")`.
 */
export async function ejecutarOperacion<T>(operacion: () => Promise<T>): Promise<ResultadoOperacion<T>> {
  try {
    return { exito: true, valor: await operacion() };
  } catch (error) {
    if (error instanceof ErrorApi) {
      return { exito: false, error };
    }
    console.error("Error inesperado:", error);
    return {
      exito: false,
      error: new ErrorApi(ESTADO_SIN_RESPUESTA, CODIGO_ERROR_DESCONOCIDO, MENSAJE_FALLO_INESPERADO),
    };
  }
}
