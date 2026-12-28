/**
 * Arma la aplicación Express: seguridad, lectura del JSON, rutas y errores.
 *
 * Este archivo NO pone el servidor a escuchar (de eso se ocupa `index.ts`), así
 * que las pruebas pueden levantarla en un puerto libre.
 *
 * Los middleware son funciones que corren una tras otra con cada petición, en el
 * orden en que se registran. Cada una puede cortar la petición con un error o
 * pasársela a la siguiente con `siguiente()`.
 */
import type { DatabaseSync } from "node:sqlite";
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from "express";
import { crearRutasProyectos } from "./rutas.js";
import { ErrorHttp, traducirError } from "./respuestas.js";

/** Tamaño máximo del cuerpo de una petición: 10 KB. Los datos de esta API son nombres cortos. */
export const LIMITE_CUERPO_BYTES = 10 * 1024;

/**
 * `Host` permitido: `127.0.0.1` o `localhost`, con puerto opcional.
 *
 * Se compara solo el nombre y no el puerto: contra el ataque de "DNS rebinding"
 * (una página ajena que apunta su dominio a 127.0.0.1) alcanza con rechazar
 * dominios que no sean los nuestros, y así no hay que conocer el puerto aquí.
 */
const HOST_PERMITIDO = /^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i;

/** `Content-Type` JSON, con parámetros opcionales como `; charset=utf-8`. */
const TIPO_JSON = /^application\/json\s*(;.*)?$/i;

/** Métodos que pueden modificar datos: exigen `Content-Type` JSON. */
const METODOS_QUE_MODIFICAN: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Función que anota un error inesperado en el registro del servidor. */
export type RegistrarError = (error: unknown) => void;

/** Registro por defecto: la consola donde corre el servidor. */
const registrarEnConsola: RegistrarError = (error) => {
  console.error("Error interno del servidor:", error);
};

/**
 * Rechaza (403) toda petición cuyo `Host` no sea local.
 *
 * Va primero de todo: una petición con un `Host` ajeno no llega a ninguna ruta.
 */
const exigirHostLocal: RequestHandler = (peticion, _respuesta, siguiente) => {
  const host = peticion.headers.host;
  if (host === undefined || !HOST_PERMITIDO.test(host)) {
    siguiente(new ErrorHttp(403, "HOST_NO_PERMITIDO", "Esta aplicación solo responde en 127.0.0.1 o localhost."));
    return;
  }
  siguiente();
};

/**
 * Exige `Content-Type: application/json` en las peticiones que modifican datos (415 si no).
 *
 * Es la defensa contra envíos de otros sitios: un navegador solo manda sin
 * pedir permiso los formularios y los textos simples (`text/plain`, etc.), no JSON.
 */
const exigirJson: RequestHandler = (peticion, _respuesta, siguiente) => {
  if (METODOS_QUE_MODIFICAN.has(peticion.method) && !TIPO_JSON.test(peticion.headers["content-type"] ?? "")) {
    siguiente(new ErrorHttp(415, "TIPO_NO_SOPORTADO", "El Content-Type debe ser application/json."));
    return;
  }
  siguiente();
};

/** Responde 404 a toda dirección que ninguna ruta atendió. */
const rutaNoEncontrada: RequestHandler = (peticion, _respuesta, siguiente) => {
  siguiente(new ErrorHttp(404, "RUTA_NO_ENCONTRADA", `No existe la dirección ${peticion.method} ${peticion.path}.`));
};

/**
 * Crea el manejador de errores definitivo: todo error que se lance en un middleware
 * o en una ruta termina aquí y sale como `{"error": {"codigo", "mensaje"}}`.
 *
 * Los errores inesperados (500) se anotan con `registrarError`, porque su
 * detalle no se le envía al cliente. Los esperados (400, 404, 409...) no se anotan.
 *
 * @param registrarError Dónde anotar los errores inesperados.
 */
function crearManejadorDeErrores(registrarError: RegistrarError): ErrorRequestHandler {
  // Express reconoce un manejador de errores por sus cuatro parámetros.
  return (error: unknown, _peticion, respuesta, siguiente) => {
    // Si ya se empezó a enviar la respuesta, Express debe cerrar la conexión.
    if (respuesta.headersSent) {
      siguiente(error);
      return;
    }
    const { estado, cuerpo } = traducirError(error);
    if (estado >= 500) {
      registrarError(error);
    }
    respuesta.status(estado).json(cuerpo);
  };
}

/**
 * Crea la aplicación completa.
 *
 * Orden de los middleware (importa):
 * 1. `Host` local (403).
 * 2. `Content-Type` JSON en POST, PATCH, PUT y DELETE (415).
 * 3. Lectura del cuerpo JSON, con límite de 10 KB (413 si lo supera, 400 si está roto).
 * 4. Rutas de proyectos (incluye el 405).
 * 5. 404 para lo demás.
 * 6. Manejador de errores.
 *
 * No se agrega CORS a propósito: sin esas cabeceras, el navegador impide que
 * una página de otro sitio lea las respuestas o envíe peticiones con JSON.
 *
 * @param baseDeDatos Conexión abierta.
 * @param registrarError Dónde anotar los errores inesperados (por defecto, la consola).
 */
export function crearApp(baseDeDatos: DatabaseSync, registrarError: RegistrarError = registrarEnConsola): Express {
  const app = express();

  // No revelar que se usa Express (por defecto agrega "X-Powered-By: Express").
  app.disable("x-powered-by");

  app.use(exigirHostLocal);
  app.use(exigirJson);
  app.use(express.json({ limit: LIMITE_CUERPO_BYTES }));
  app.use("/api/proyectos", crearRutasProyectos(baseDeDatos));
  app.use(rutaNoEncontrada);
  app.use(crearManejadorDeErrores(registrarError));

  return app;
}
