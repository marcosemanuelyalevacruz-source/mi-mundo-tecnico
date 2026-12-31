/**
 * Bloque de confirmación para eliminar un proyecto. Aparece dentro de la fila.
 *
 * Eliminar solo borra el proyecto y sus carpetas de la base de datos: no toca
 * ningún archivo del disco (decisión 6). El bloque lo dice antes de pedir la
 * confirmación, que consiste en escribir el nombre exacto del proyecto.
 *
 * No habla con el servidor: recibe por `alEliminar` la función que lo hace
 * (viene de `useProyectos`). Si el servidor rechaza la confirmación (400) o
 * falla, muestra su mensaje y el bloque sigue abierto. Si el proyecto ya no
 * existe (404) o se elimina bien, el hook recarga la lista y la fila desaparece.
 *
 * Limitación conocida: si el proyecto se renombró desde otra pestaña, este
 * bloque sigue pidiendo el nombre viejo y el servidor responde 400. El hook no
 * recarga la lista en ese caso, así que hay que cancelar y recargar la página.
 */
import { type FormEvent, useState } from "react";
import type { Proyecto } from "../tipos";
import { confirmacionCoincide } from "../utilidades/confirmacion";
import type { ResultadoOperacion } from "../utilidades/ejecutarOperacion";
import { MensajeError } from "./MensajeError";

/** Datos que recibe el componente. */
interface PropiedadesDialogoEliminar {
  proyecto: Proyecto;
  /** Elimina el proyecto con ese id, enviando el texto escrito como confirmación. */
  alEliminar: (id: number, confirmacion: string) => Promise<ResultadoOperacion<unknown>>;
  /** Cierra el bloque sin eliminar nada. */
  alCancelar: () => void;
}

export function DialogoEliminar({ proyecto, alEliminar, alCancelar }: PropiedadesDialogoEliminar) {
  // Lo que el usuario escribió para confirmar.
  const [texto, setTexto] = useState("");
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // El botón solo se habilita si el texto es idéntico al nombre (misma regla que el servidor).
  const coincide = confirmacionCoincide(proyecto.nombre, texto);

  async function eliminar(evento: FormEvent<HTMLFormElement>): Promise<void> {
    evento.preventDefault();
    // Se vuelve a comprobar aquí: apretar Enter no debe saltarse la regla del botón.
    if (enviando || !coincide) {
      return;
    }

    setEnviando(true);
    setMensajeError(null);
    const resultado = await alEliminar(proyecto.id, texto);
    setEnviando(false);

    // Si salió bien no hay nada más que hacer: el hook recarga la lista y esta fila desaparece.
    if (!resultado.exito) {
      setMensajeError(resultado.error.message);
    }
  }

  return (
    <form aria-label={`Eliminar el proyecto ${proyecto.nombre}`} onSubmit={(evento) => void eliminar(evento)}>
      <p>
        <strong>Se eliminará el proyecto «{proyecto.nombre}»</strong> y sus carpetas registradas en la base de datos
        de la aplicación. Esta acción no se puede deshacer.
      </p>
      <p>
        No se borra ni se modifica ningún archivo de tu disco. Las copias que haya en <code>biblioteca/</code> quedan
        donde están.
      </p>
      <label>
        Para confirmar, escribí el nombre exacto, respetando mayúsculas, tildes y espacios: «{proyecto.nombre}»{" "}
        {/* Sin autocompletado ni corrector: cambiarían el texto y no coincidiría con el nombre. */}
        <input
          type="text"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
        />
      </label>{" "}
      <button type="submit" disabled={!coincide || enviando}>
        {enviando ? "Eliminando…" : "Eliminar definitivamente"}
      </button>{" "}
      <button type="button" onClick={alCancelar} disabled={enviando}>
        Cancelar
      </button>
      {mensajeError !== null && <MensajeError mensaje={mensajeError} />}
    </form>
  );
}
