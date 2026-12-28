/**
 * Ayudas para armar las respuestas del servidor: convierte los datos al formato
 * JSON de la API y traduce cada error a su código HTTP.
 *
 * No depende de Express ni de la base de datos: solo recibe datos y errores y
 * devuelve datos. Así se prueba sin levantar un servidor.
 */
import {
  ErrorConfirmacionIncorrecta,
  ErrorProyecto,
  ErrorProyectoDuplicado,
  ErrorProyectoNoEncontrado,
  type Proyecto,
} from "../baseDeDatos/proyectos.js";
import { ErrorNombreInvalido } from "../utilidades/limpiarNombre.js";

/** Un proyecto tal como lo ve el frontend: campos en `snake_case` (decisión 10). */
export interface ProyectoJson {
  id: number;
  nombre: string;
  kanban_modificado_en: string;
}

/** Cuerpo de toda respuesta de error: `{"error": {"codigo": "...", "mensaje": "..."}}`. */
export interface CuerpoError {
  error: {
    /** Texto corto y fijo que el frontend puede usar para decidir qué hacer. */
    codigo: string;
    /** Explicación para mostrar al usuario. */
    mensaje: string;
  };
}

/** Un error ya traducido: el código HTTP y el cuerpo a enviar. */
export interface ErrorTraducido {
  estado: number;
  cuerpo: CuerpoError;
}

/**
 * Error de HTTP que lanzan los middleware (por ejemplo, un `Host` no permitido
 * o un `Content-Type` incorrecto). Lleva su propio código HTTP.
 */
export class ErrorHttp extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorHttp";
  }
}

/**
 * Convierte un proyecto al formato JSON de la API.
 *
 * Aquí se cambia `kanbanModificadoEn` (camelCase, como en el código) por
 * `kanban_modificado_en` (snake_case, como en la base y en la API). Se arma el
 * objeto campo por campo, así que cualquier dato de más (como `carpetaFisica`,
 * que es interno) nunca llega al frontend.
 */
export function proyectoAJson(proyecto: Proyecto): ProyectoJson {
  return {
    id: proyecto.id,
    nombre: proyecto.nombre,
    kanban_modificado_en: proyecto.kanbanModificadoEn,
  };
}

/** Cómo se traduce cada clase de error de proyecto. */
interface TraduccionDeProyecto {
  clase: new (...argumentos: never[]) => Error;
  estado: number;
  codigo: string;
}

/**
 * Traducciones de errores de proyecto a HTTP.
 *
 * IMPORTANTE: el orden importa. Se usa `instanceof`, y las subclases también son
 * `ErrorProyecto`, así que van ANTES que la clase general. Si `ErrorProyecto`
 * estuviera primero, un duplicado respondería 400 en vez de 409.
 */
const TRADUCCIONES_DE_PROYECTO: readonly TraduccionDeProyecto[] = [
  { clase: ErrorProyectoDuplicado, estado: 409, codigo: "NOMBRE_REPETIDO" },
  { clase: ErrorProyectoNoEncontrado, estado: 404, codigo: "PROYECTO_NO_ENCONTRADO" },
  { clase: ErrorConfirmacionIncorrecta, estado: 400, codigo: "CONFIRMACION_INCORRECTA" },
  { clase: ErrorProyecto, estado: 400, codigo: "DATOS_INVALIDOS" },
  { clase: ErrorNombreInvalido, estado: 400, codigo: "NOMBRE_INVALIDO" },
];

/** Mensajes fijos para los errores de lectura del cuerpo que lanza Express, según su `type`. */
const ERRORES_DE_CUERPO: Readonly<Record<string, { codigo: string; mensaje: string }>> = {
  "entity.too.large": { codigo: "CUERPO_MUY_GRANDE", mensaje: "El cuerpo de la petición es demasiado grande." },
  "entity.parse.failed": { codigo: "JSON_INVALIDO", mensaje: "El cuerpo de la petición no es un JSON válido." },
};

/** Respuesta para un error de lectura del cuerpo cuyo `type` no está en la tabla. */
const ERROR_DE_CUERPO_GENERICO = {
  codigo: "SOLICITUD_INVALIDA",
  mensaje: "La petición no se pudo leer.",
};

/** Forma de los errores que lanza Express al leer el cuerpo (traen `status` y `type`). */
interface ErrorDeCuerpo {
  status: number;
  type: string;
}

/** Indica si `error` es un error de cliente (4xx) de los que lanza Express al leer el cuerpo. */
function esErrorDeCuerpo(error: unknown): error is ErrorDeCuerpo {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { status, type } = error as Partial<ErrorDeCuerpo>;
  return typeof status === "number" && status >= 400 && status < 500 && typeof type === "string";
}

/** Arma un {@link ErrorTraducido}. */
function traducido(estado: number, codigo: string, mensaje: string): ErrorTraducido {
  return { estado, cuerpo: { error: { codigo, mensaje } } };
}

/**
 * Traduce cualquier error a un código HTTP y un cuerpo JSON.
 *
 * - Errores esperados (de proyecto, de nombre, de HTTP, de lectura del cuerpo):
 *   su código propio y un mensaje claro.
 * - Cualquier otro (un fallo de la base, un bug): 500 con un mensaje genérico.
 *   El detalle no se envía al cliente, porque podría revelar rutas o datos internos;
 *   quien llama es responsable de registrarlo en el servidor.
 *
 * @param error Lo que se lanzó (puede no ser un `Error`).
 */
export function traducirError(error: unknown): ErrorTraducido {
  if (error instanceof ErrorHttp) {
    return traducido(error.estado, error.codigo, error.message);
  }

  for (const { clase, estado, codigo } of TRADUCCIONES_DE_PROYECTO) {
    if (error instanceof clase) {
      return traducido(estado, codigo, error.message);
    }
  }

  if (esErrorDeCuerpo(error)) {
    const { codigo, mensaje } = ERRORES_DE_CUERPO[error.type] ?? ERROR_DE_CUERPO_GENERICO;
    return traducido(error.status, codigo, mensaje);
  }

  return traducido(500, "ERROR_INTERNO", "Error interno del servidor.");
}
