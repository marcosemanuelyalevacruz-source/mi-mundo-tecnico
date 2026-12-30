/**
 * Una fila de la lista: muestra el nombre de un proyecto y permite renombrarlo.
 *
 * Tiene dos modos:
 * - lectura: el nombre y el botón "Renombrar";
 * - edición: un campo con el nombre, "Guardar" y "Cancelar".
 *
 * No habla con el servidor: recibe por `alRenombrar` la función que lo hace
 * (viene de `useProyectos`). Si el servidor rechaza el nombre (400, 409) o el
 * proyecto ya no existe (404), muestra su mensaje en la fila. Renombrar solo
 * cambia la base de datos, no el disco (decisión 30).
 */
import { type FormEvent, useState } from "react";
import type { Proyecto } from "../tipos";
import type { ResultadoOperacion } from "../utilidades/ejecutarOperacion";
import { MensajeError } from "./MensajeError";

/** Datos que recibe el componente. */
interface PropiedadesItemProyecto {
  proyecto: Proyecto;
  /** Cambia el nombre del proyecto con ese id. Devuelve si salió bien o el error. */
  alRenombrar: (id: number, nombre: string) => Promise<ResultadoOperacion<unknown>>;
}

export function ItemProyecto({ proyecto, alRenombrar }: PropiedadesItemProyecto) {
  const [editando, setEditando] = useState(false);
  // Lo que el usuario escribe mientras edita; el nombre real sigue siendo `proyecto.nombre`.
  const [nombreNuevo, setNombreNuevo] = useState(proyecto.nombre);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /** Pasa a modo edición con el nombre actual como punto de partida. */
  function empezarEdicion(): void {
    setNombreNuevo(proyecto.nombre);
    setMensajeError(null);
    setEditando(true);
  }

  /** Vuelve a modo lectura sin guardar nada. */
  function cancelar(): void {
    setMensajeError(null);
    setEditando(false);
  }

  async function guardar(evento: FormEvent<HTMLFormElement>): Promise<void> {
    evento.preventDefault();
    if (enviando) {
      return;
    }

    setEnviando(true);
    setMensajeError(null);
    const resultado = await alRenombrar(proyecto.id, nombreNuevo);
    setEnviando(false);

    if (resultado.exito) {
      setEditando(false);
    } else {
      // Se queda en modo edición con lo escrito, para poder corregirlo.
      setMensajeError(resultado.error.message);
    }
  }

  return (
    <li>
      {editando ? (
        <form onSubmit={(evento) => void guardar(evento)}>
          <input
            type="text"
            aria-label={`Nuevo nombre para ${proyecto.nombre}`}
            value={nombreNuevo}
            onChange={(evento) => setNombreNuevo(evento.target.value)}
          />{" "}
          <button type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar"}
          </button>{" "}
          <button type="button" onClick={cancelar} disabled={enviando}>
            Cancelar
          </button>
        </form>
      ) : (
        <>
          <span>{proyecto.nombre}</span>{" "}
          <button type="button" onClick={empezarEdicion}>
            Renombrar
          </button>
        </>
      )}
      {mensajeError !== null && <MensajeError mensaje={mensajeError} />}
    </li>
  );
}
