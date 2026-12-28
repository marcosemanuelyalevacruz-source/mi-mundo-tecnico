/**
 * Puesta en marcha del servidor: qué puerto usar y cómo ponerlo a escuchar.
 *
 * Vive aparte de `index.ts` (el programa que arranca todo) para poder probar
 * estas funciones sin abrir la base de datos real ni el puerto 3000.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";

/**
 * Única dirección en la que escucha el servidor: la interfaz local.
 *
 * Es una constante y NO se lee de `.env` a propósito: así nadie puede abrir la
 * app a la red por error (decisión 1). Con `127.0.0.1`, solo esta computadora se conecta.
 */
export const HOST_ESCUCHA = "127.0.0.1";

/** Puerto que se usa si no se define `PUERTO`. */
export const PUERTO_POR_DEFECTO = 3000;

/** Se lanza cuando la configuración del arranque no sirve (puerto inválido o en uso). */
export class ErrorConfiguracion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorConfiguracion";
  }
}

/** Solo dígitos, sin signo, decimales ni notación científica. */
const FORMATO_PUERTO = /^\d+$/;

/** Puerto más alto que existe. */
const PUERTO_MAXIMO = 65535;

/**
 * Decide en qué puerto escucha el servidor.
 *
 * Por defecto 3000. Se puede cambiar con la variable `PUERTO` (por ejemplo en `.env`).
 * Un valor vacío cuenta como "no definida".
 *
 * @param entorno Variables de entorno (por defecto las del proceso; se recibe
 *   como parámetro para poder probar la función).
 * @returns Un puerto entre 1 y 65535.
 * @throws {ErrorConfiguracion} Si `PUERTO` no es un entero entre 1 y 65535.
 */
export function leerPuerto(entorno: NodeJS.ProcessEnv = process.env): number {
  const configurado = entorno["PUERTO"]?.trim();
  if (configurado === undefined || configurado === "") {
    return PUERTO_POR_DEFECTO;
  }

  const puerto = Number(configurado);
  if (!FORMATO_PUERTO.test(configurado) || puerto < 1 || puerto > PUERTO_MAXIMO) {
    throw new ErrorConfiguracion(`PUERTO debe ser un número entero entre 1 y ${PUERTO_MAXIMO}, pero es "${configurado}".`);
  }
  return puerto;
}

/** Servidor ya escuchando. */
export interface ServidorIniciado {
  servidor: Server;
  /** Puerto real en el que escucha (útil cuando se pidió el 0, que elige uno libre). */
  puerto: number;
  /** Deja de aceptar conexiones y espera a que terminen las que están en curso. */
  cerrar: () => Promise<void>;
}

/** Traduce un error de `listen` a un mensaje que diga qué hacer. */
function traducirErrorDeArranque(error: NodeJS.ErrnoException, puerto: number): Error {
  if (error.code === "EADDRINUSE") {
    return new ErrorConfiguracion(`El puerto ${puerto} ya está en uso. Cerrá el otro programa o cambiá PUERTO.`);
  }
  if (error.code === "EACCES") {
    return new ErrorConfiguracion(`No hay permiso para usar el puerto ${puerto}. Elegí uno mayor a 1024 con PUERTO.`);
  }
  return error;
}

/**
 * Pone la aplicación a escuchar en {@link HOST_ESCUCHA}.
 *
 * @param app Aplicación creada con `crearApp`.
 * @param puerto Puerto en el que escuchar; con `0` el sistema elige uno libre (se usa en las pruebas).
 * @returns El servidor ya escuchando.
 * @throws {ErrorConfiguracion} Si el puerto está en uso o no se tiene permiso para usarlo.
 */
export function iniciarServidor(app: Express, puerto: number): Promise<ServidorIniciado> {
  const servidor = createServer(app);

  return new Promise((resolver, rechazar) => {
    const alFallar = (error: NodeJS.ErrnoException): void => {
      rechazar(traducirErrorDeArranque(error, puerto));
    };
    servidor.once("error", alFallar);

    servidor.listen(puerto, HOST_ESCUCHA, () => {
      servidor.off("error", alFallar);
      resolver({
        servidor,
        puerto: (servidor.address() as AddressInfo).port,
        cerrar: () =>
          new Promise<void>((resolverCierre, rechazarCierre) => {
            servidor.close((error) => (error === undefined ? resolverCierre() : rechazarCierre(error)));
            // Las conexiones en reposo (keep-alive) no tienen nada pendiente: se cierran ya.
            servidor.closeIdleConnections();
          }),
      });
    });
  });
}
