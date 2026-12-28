/**
 * Rutas de proyectos: crear, listar, renombrar y eliminar.
 *
 * Cada ruta es un par método + dirección. Este archivo solo hace de puente
 * entre HTTP y la base de datos: lee y valida lo que llega, llama a la función
 * de `proyectos.ts` y arma la respuesta. No contiene reglas de negocio.
 *
 * Los errores no se atrapan aquí: se lanzan y Express los entrega al manejador
 * de errores de la aplicación, que los traduce con `traducirError`.
 */
import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import {
  crearProyecto,
  eliminarProyecto,
  listarProyectos,
  renombrarProyecto,
} from "../baseDeDatos/proyectos.js";
import { proyectoAJson } from "./respuestas.js";
import { leerId, leerTextoDelCuerpo } from "./validaciones.js";

/**
 * Crea el grupo de rutas de proyectos. Se monta en `/api/proyectos` (ver `app.ts`),
 * así que las direcciones de abajo son relativas a ese prefijo.
 *
 * Requiere que antes se haya montado `express.json()`, que lee el cuerpo JSON
 * y lo deja en `req.body`.
 *
 * @param baseDeDatos Conexión abierta.
 */
export function crearRutasProyectos(baseDeDatos: DatabaseSync): Router {
  const rutas = Router();

  // GET /api/proyectos: "dame la lista". No cambia nada.
  rutas.get("/", (_peticion, respuesta) => {
    respuesta.status(200).json(listarProyectos(baseDeDatos).map(proyectoAJson));
  });

  // POST /api/proyectos: "creá un proyecto con estos datos". El nombre viaja en el cuerpo.
  rutas.post("/", (peticion, respuesta) => {
    const nombre = leerTextoDelCuerpo(peticion.body, "nombre");
    const proyecto = crearProyecto(baseDeDatos, nombre);
    respuesta
      .status(201)
      // Location indica dónde quedó el proyecto nuevo; baseUrl es el prefijo donde se montó el grupo.
      .location(`${peticion.baseUrl}/${proyecto.id}`)
      .json(proyectoAJson(proyecto));
  });

  // PATCH /api/proyectos/7: "cambiá una parte del proyecto 7" (acá, su nombre).
  rutas.patch("/:id", (peticion, respuesta) => {
    const id = leerId(peticion.params.id);
    const nombre = leerTextoDelCuerpo(peticion.body, "nombre");
    respuesta.status(200).json(proyectoAJson(renombrarProyecto(baseDeDatos, id, nombre)));
  });

  // DELETE /api/proyectos/7: "borrá el proyecto 7". Exige escribir su nombre en el cuerpo.
  rutas.delete("/:id", (peticion, respuesta) => {
    const id = leerId(peticion.params.id);
    const confirmacion = leerTextoDelCuerpo(peticion.body, "confirmacion");
    eliminarProyecto(baseDeDatos, id, confirmacion);
    // 204: salió bien y no hay nada que devolver.
    respuesta.status(204).end();
  });

  return rutas;
}
