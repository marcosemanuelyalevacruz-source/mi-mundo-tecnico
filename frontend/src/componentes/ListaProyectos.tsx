/**
 * Lista de proyectos. Solo dibuja lo que recibe: no pide datos ni guarda estado
 * propio (cada fila lo guarda en `ItemProyecto`).
 */
import type { Proyecto } from "../tipos";
import type { ResultadoOperacion } from "../utilidades/ejecutarOperacion";
import { ItemProyecto } from "./ItemProyecto";

/** Datos que recibe el componente (en React se llaman "props"). */
interface PropiedadesListaProyectos {
  proyectos: Proyecto[];
  /** Cambia el nombre de un proyecto; se pasa a cada fila. */
  alRenombrar: (id: number, nombre: string) => Promise<ResultadoOperacion<unknown>>;
  /** Elimina un proyecto tras confirmar su nombre; se pasa a cada fila. */
  alEliminar: (id: number, confirmacion: string) => Promise<ResultadoOperacion<unknown>>;
}

/** Muestra un aviso si no hay proyectos, o la lista con una fila por proyecto. */
export function ListaProyectos({ proyectos, alRenombrar, alEliminar }: PropiedadesListaProyectos) {
  if (proyectos.length === 0) {
    return <p>Todavía no hay proyectos.</p>;
  }

  return (
    <ul>
      {proyectos.map((proyecto) => (
        // `key` ayuda a React a saber cuál fila es cuál cuando la lista cambia: con el
        // `id`, cada fila conserva su propio estado (por ejemplo, estar en edición)
        // aunque la lista se recargue o cambie de orden.
        <ItemProyecto
          key={proyecto.id}
          proyecto={proyecto}
          alRenombrar={alRenombrar}
          alEliminar={alEliminar}
        />
      ))}
    </ul>
  );
}
