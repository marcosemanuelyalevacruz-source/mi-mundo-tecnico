/**
 * Una fila de la lista: muestra el nombre de un proyecto y permite renombrarlo
 * o eliminarlo.
 *
 * Tiene tres modos (`Modo`), uno solo a la vez:
 * - lectura: el nombre y los botones "Renombrar" y "Eliminar";
 * - edición: un campo con el nombre, "Guardar" y "Cancelar";
 * - eliminación: el nombre y el bloque `DialogoEliminar`, que pide escribir
 *   el nombre exacto para confirmar.
 *
 * No habla con el servidor: recibe por `alRenombrar` y `alEliminar` las
 * funciones que lo hacen (vienen de `useProyectos`). Si el servidor rechaza el
 * nombre (400, 409) muestra su mensaje en la fila; si el proyecto ya no existe
 * (404) el hook recarga la lista y la fila desaparece. Renombrar solo cambia
 * la base de datos, no el disco (decisión 30); eliminar tampoco toca el disco
 * (decisión 6).
 */
import { type FormEvent, useState } from "react";
import type { Proyecto } from "../tipos";
import type { ResultadoOperacion } from "../utilidades/ejecutarOperacion";
import { DialogoEliminar } from "./DialogoEliminar";
import { MensajeError } from "./MensajeError";

/** Qué está haciendo la fila ahora mismo. */
type Modo = "lectura" | "edicion" | "eliminacion";

/** Datos que recibe el componente. */
interface PropiedadesItemProyecto {
  proyecto: Proyecto;
  /** Cambia el nombre del proyecto con ese id. Devuelve si salió bien o el error. */
  alRenombrar: (id: number, nombre: string) => Promise<ResultadoOperacion<unknown>>;
  /** Elimina el proyecto con ese id si `confirmacion` es su nombre exacto. */
  alEliminar: (id: number, confirmacion: string) => Promise<ResultadoOperacion<unknown>>;
}

export function ItemProyecto({ proyecto, alRenombrar, alEliminar }: PropiedadesItemProyecto) {
  const [modo, setModo] = useState<Modo>("lectura");
  // Lo que el usuario escribe mientras edita; el nombre real sigue siendo `proyecto.nombre`.
  const [nombreNuevo, setNombreNuevo] = useState(proyecto.nombre);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /** Pasa a modo edición con el nombre actual como punto de partida. */
  function empezarEdicion(): void {
    setNombreNuevo(proyecto.nombre);
    setMensajeError(null);
    setModo("edicion");
  }

  /** Vuelve a modo lectura sin guardar nada. */
  function cancelar(): void {
    setMensajeError(null);
    setModo("lectura");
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
      setModo("lectura");
    } else {
      // Se queda en modo edición con lo escrito, para poder corregirlo.
      setMensajeError(resultado.error.message);
    }
  }

  return (
    <li>
      {modo === "edicion" ? (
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
          {modo === "lectura" && (
            <>
              <button type="button" onClick={empezarEdicion}>
                Renombrar
              </button>{" "}
              <button type="button" onClick={() => setModo("eliminacion")}>
                Eliminar
              </button>
            </>
          )}
          {modo === "eliminacion" && (
            <DialogoEliminar
              proyecto={proyecto}
              alEliminar={alEliminar}
              alCancelar={() => setModo("lectura")}
            />
          )}
        </>
      )}
      {mensajeError !== null && <MensajeError mensaje={mensajeError} />}
    </li>
  );
}
