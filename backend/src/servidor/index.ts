/**
 * Programa que arranca Mi Mundo Técnico: abre la base de datos real, arma la
 * aplicación y la pone a escuchar solo en 127.0.0.1.
 *
 * Se ejecuta con `npm run iniciar`. Aquí no hay lógica que probar: lo que sí la
 * tiene (leer el puerto, escuchar, la seguridad) está en `arranque.ts` y `app.ts`.
 */
import type { DatabaseSync } from "node:sqlite";
import { abrirBaseDeDatos, obtenerRutaBaseDatos } from "../baseDeDatos/conexion.js";
import { crearApp } from "./app.js";
import { HOST_ESCUCHA, iniciarServidor, leerPuerto } from "./arranque.js";

/** Señales con las que se pide cerrar el programa: Ctrl+C y el cierre normal del sistema. */
const SENALES_DE_CIERRE = ["SIGINT", "SIGTERM"] as const;

async function main(): Promise<void> {
  // El puerto se valida primero: es lo más barato de comprobar y no deja nada abierto si falla.
  const puerto = leerPuerto();
  const rutaBase = obtenerRutaBaseDatos();

  let baseDeDatos: DatabaseSync | undefined;
  try {
    baseDeDatos = abrirBaseDeDatos(rutaBase);
    const { cerrar } = await iniciarServidor(crearApp(baseDeDatos), puerto);
    const base = baseDeDatos;

    console.log(`Mi Mundo Técnico escuchando en http://${HOST_ESCUCHA}:${puerto}`);
    console.log(`Base de datos: ${rutaBase}`);
    console.log("Ctrl+C para cerrar.");

    // Cierre ordenado: primero se dejan de aceptar conexiones y después se cierra la base.
    for (const senal of SENALES_DE_CIERRE) {
      process.once(senal, () => {
        cerrar()
          .catch((error: unknown) => console.error("Error al cerrar el servidor:", error))
          .finally(() => {
            base.close();
            process.exit(0);
          });
      });
    }
  } catch (error) {
    baseDeDatos?.close();
    throw error;
  }
}

main().catch((error: unknown) => {
  // Los errores esperados (puerto en uso, ruta inválida) traen un mensaje que dice qué hacer.
  console.error(`No se pudo iniciar: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
