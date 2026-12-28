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
import { type RequestHandler, Router } from "express";
import {
  crearProyecto,
  eliminarProyecto,
  listarProyectos,
  renombrarProyecto,
} from "../baseDeDatos/proyectos.js";
import { ErrorHttp, proyectoAJson } from "./respuestas.js";
import { leerId, leerTextoDelCuerpo } from "./validaciones.js";

/**
 * Crea el manejador que responde 405 (método no permitido) y avisa con la
 * cabecera `Allow` cuáles métodos sí se admiten en esa dirección.
 *
 * Se coloca al final de cada dirección: como los métodos permitidos ya
 * respondieron antes, solo lo alcanzan los demás (PUT, OPTIONS, etc.).
 *
 * @param permitidos Métodos que la dirección admite, por ejemplo `["GET", "POST"]`.
 */
function rechazarMetodo(permitidos: readonly string[]): RequestHandler {
  const lista = permitidos.join(", ");
  return (_peticion, respuesta, siguiente) => {
    respuesta.set("Allow", lista);
    siguiente(new ErrorHttp(405, "METODO_NO_PERMITIDO", `Método no permitido en esta dirección. Se permite: ${lista}.`));
  };
}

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

  // Dirección "/api/proyectos": la lista y la creación.
  rutas
    .route("/")
    // GET: "dame la lista". No cambia nada.
    .get((_peticion, respuesta) => {
      respuesta.status(200).json(listarProyectos(baseDeDatos).map(proyectoAJson));
    })
    // POST: "creá un proyecto con estos datos". El nombre viaja en el cuerpo.
    .post((peticion, respuesta) => {
      const nombre = leerTextoDelCuerpo(peticion.body, "nombre");
      const proyecto = crearProyecto(baseDeDatos, nombre);
      respuesta
        .status(201)
        // Location indica dónde quedó el proyecto nuevo; baseUrl es el prefijo donde se montó el grupo.
        .location(`${peticion.baseUrl}/${proyecto.id}`)
        .json(proyectoAJson(proyecto));
    })
    .all(rechazarMetodo(["GET", "POST"]));

  // Dirección "/api/proyectos/7": un proyecto en particular.
  rutas
    .route("/:id")
    // PATCH: "cambiá una parte del proyecto 7" (acá, su nombre).
    .patch((peticion, respuesta) => {
      const id = leerId(peticion.params.id);
      const nombre = leerTextoDelCuerpo(peticion.body, "nombre");
      respuesta.status(200).json(proyectoAJson(renombrarProyecto(baseDeDatos, id, nombre)));
    })
    // DELETE: "borrá el proyecto 7". Exige escribir su nombre en el cuerpo.
    .delete((peticion, respuesta) => {
      const id = leerId(peticion.params.id);
      const confirmacion = leerTextoDelCuerpo(peticion.body, "confirmacion");
      eliminarProyecto(baseDeDatos, id, confirmacion);
      // 204: salió bien y no hay nada que devolver.
      respuesta.status(204).end();
    })
    .all(rechazarMetodo(["PATCH", "DELETE"]));

  return rutas;
}
