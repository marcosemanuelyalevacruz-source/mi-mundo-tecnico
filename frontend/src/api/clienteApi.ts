/**
 * Cliente de la API de proyectos: el ÚNICO archivo del frontend que habla con el servidor.
 *
 * Los componentes llaman a estas funciones y no usan `fetch` directamente, así
 * las direcciones, las cabeceras y la traducción de errores están en un solo lugar.
 *
 * Las direcciones son relativas (`/api/proyectos`), nunca `http://127.0.0.1:3000/...`:
 * en desarrollo Vite reenvía `/api` al servidor (ver `vite.config.ts`), y el
 * navegador cree que todo viene del mismo origen. El servidor no envía CORS a propósito.
 *
 * Toda función falla siempre con un {@link ErrorApi}, nunca con otro tipo de error.
 */
import type { CuerpoError, Proyecto } from "../tipos";

/** Dirección base de las rutas de proyectos. */
const DIRECCION_PROYECTOS = "/api/proyectos";

/** Estado que se usa en un {@link ErrorApi} cuando no hubo respuesta del servidor (no es un código HTTP real). */
export const ESTADO_SIN_RESPUESTA = 0;

/** Códigos de error que inventa el frontend (los del servidor llegan en la respuesta). */
export const CODIGO_SIN_CONEXION = "SIN_CONEXION";
export const CODIGO_RESPUESTA_INVALIDA = "RESPUESTA_INVALIDA";
export const CODIGO_ERROR_DESCONOCIDO = "ERROR_DESCONOCIDO";

const MENSAJE_SIN_CONEXION = "No se pudo conectar con el servidor. Verificá que esté iniciado.";
const MENSAJE_RESPUESTA_INVALIDA = "El servidor respondió con un formato inesperado.";
const MENSAJE_ERROR_DESCONOCIDO = "No se pudo completar la operación.";

/**
 * Error de una llamada a la API.
 *
 * Los componentes lo usan para decidir qué mostrar:
 * - `estado`: código HTTP (400, 404, 409...) o {@link ESTADO_SIN_RESPUESTA} si no hubo respuesta.
 * - `codigo`: texto fijo, como `NOMBRE_REPETIDO`.
 * - `message`: explicación lista para mostrar al usuario.
 */
export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

/** Métodos HTTP que usa esta API. */
type Metodo = "GET" | "POST" | "PATCH" | "DELETE";

/** Qué pedirle al servidor. */
interface Peticion {
  metodo: Metodo;
  direccion: string;
  /** Datos a enviar como JSON. Si falta, la petición no lleva cuerpo ni `Content-Type`. */
  cuerpo?: Record<string, string>;
}

/** Indica si `valor` es un objeto del que se pueden leer campos. */
function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

/** Indica si `valor` tiene la forma de un {@link Proyecto}. */
function esProyecto(valor: unknown): valor is Proyecto {
  return (
    esObjeto(valor) &&
    typeof valor["id"] === "number" &&
    typeof valor["nombre"] === "string" &&
    typeof valor["kanban_modificado_en"] === "string"
  );
}

/** Indica si `valor` tiene la forma de un {@link CuerpoError}. */
function esCuerpoError(valor: unknown): valor is CuerpoError {
  if (!esObjeto(valor) || !esObjeto(valor["error"])) {
    return false;
  }
  return typeof valor["error"]["codigo"] === "string" && typeof valor["error"]["mensaje"] === "string";
}

/**
 * Convierte una respuesta de error del servidor (400, 404, 409, 500...) en un {@link ErrorApi}.
 *
 * Si el cuerpo no tiene el formato del servidor (por ejemplo, la página de error
 * del proxy cuando el servidor está apagado), usa un mensaje genérico.
 */
async function leerError(respuesta: Response): Promise<ErrorApi> {
  let cuerpo: unknown;
  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = undefined;
  }
  if (esCuerpoError(cuerpo)) {
    return new ErrorApi(respuesta.status, cuerpo.error.codigo, cuerpo.error.mensaje);
  }
  return new ErrorApi(respuesta.status, CODIGO_ERROR_DESCONOCIDO, MENSAJE_ERROR_DESCONOCIDO);
}

/**
 * Envía la petición y devuelve la respuesta si salió bien (2xx).
 *
 * `Content-Type: application/json` se agrega solo cuando hay cuerpo: el servidor
 * lo exige en POST, PATCH y DELETE (si falta, responde 415).
 *
 * @throws {ErrorApi} Si no hubo conexión o el servidor respondió con un error.
 */
async function enviar({ metodo, direccion, cuerpo }: Peticion): Promise<Response> {
  const opciones: RequestInit = { method: metodo };
  if (cuerpo !== undefined) {
    opciones.headers = { "Content-Type": "application/json" };
    opciones.body = JSON.stringify(cuerpo);
  }

  let respuesta: Response;
  try {
    respuesta = await fetch(direccion, opciones);
  } catch {
    // `fetch` solo lanza cuando no logra comunicarse (servidor apagado, sin red).
    throw new ErrorApi(ESTADO_SIN_RESPUESTA, CODIGO_SIN_CONEXION, MENSAJE_SIN_CONEXION);
  }

  // Un 400, 404 o 409 NO lanza error en `fetch`: hay que revisarlo a mano.
  if (!respuesta.ok) {
    throw await leerError(respuesta);
  }
  return respuesta;
}

/**
 * Envía la petición y lee el JSON de la respuesta.
 *
 * @throws {ErrorApi} Si falla el envío o el servidor no devolvió un JSON válido.
 */
async function enviarYLeerJson(peticion: Peticion): Promise<unknown> {
  const respuesta = await enviar(peticion);
  try {
    return await respuesta.json();
  } catch {
    throw new ErrorApi(respuesta.status, CODIGO_RESPUESTA_INVALIDA, MENSAJE_RESPUESTA_INVALIDA);
  }
}

/** Devuelve `valor` si es un {@link Proyecto}; si no, lanza {@link ErrorApi}. */
function exigirProyecto(valor: unknown): Proyecto {
  if (!esProyecto(valor)) {
    throw new ErrorApi(ESTADO_SIN_RESPUESTA, CODIGO_RESPUESTA_INVALIDA, MENSAJE_RESPUESTA_INVALIDA);
  }
  return valor;
}

/**
 * Pide la lista de proyectos (`GET /api/proyectos`).
 *
 * @throws {ErrorApi} Si falla la conexión o la respuesta no es una lista de proyectos.
 */
export async function listarProyectos(): Promise<Proyecto[]> {
  const datos = await enviarYLeerJson({ metodo: "GET", direccion: DIRECCION_PROYECTOS });
  if (!Array.isArray(datos)) {
    throw new ErrorApi(ESTADO_SIN_RESPUESTA, CODIGO_RESPUESTA_INVALIDA, MENSAJE_RESPUESTA_INVALIDA);
  }
  return datos.map(exigirProyecto);
}

/**
 * Crea un proyecto (`POST /api/proyectos`).
 *
 * @param nombre Nombre escrito por el usuario; el servidor lo valida.
 * @returns El proyecto creado.
 * @throws {ErrorApi} 400 si el nombre no sirve, 409 si ya existe uno equivalente.
 */
export async function crearProyecto(nombre: string): Promise<Proyecto> {
  const datos = await enviarYLeerJson({ metodo: "POST", direccion: DIRECCION_PROYECTOS, cuerpo: { nombre } });
  return exigirProyecto(datos);
}

/**
 * Cambia el nombre de un proyecto (`PATCH /api/proyectos/:id`).
 *
 * @returns El proyecto con su nombre nuevo.
 * @throws {ErrorApi} 400 si el nombre no sirve, 404 si el proyecto no existe, 409 si el nombre ya existe.
 */
export async function renombrarProyecto(id: number, nombre: string): Promise<Proyecto> {
  const datos = await enviarYLeerJson({
    metodo: "PATCH",
    direccion: `${DIRECCION_PROYECTOS}/${id}`,
    cuerpo: { nombre },
  });
  return exigirProyecto(datos);
}

/**
 * Elimina un proyecto (`DELETE /api/proyectos/:id`). Solo borra registros de la
 * base de datos, no toca ningún archivo del disco (decisión 6).
 *
 * @param confirmacion Nombre del proyecto escrito por el usuario; el servidor lo compara de forma exacta.
 * @throws {ErrorApi} 400 si la confirmación no coincide, 404 si el proyecto no existe.
 */
export async function eliminarProyecto(id: number, confirmacion: string): Promise<void> {
  // Responde 204 (sin cuerpo): no se lee JSON.
  await enviar({ metodo: "DELETE", direccion: `${DIRECCION_PROYECTOS}/${id}`, cuerpo: { confirmacion } });
}
