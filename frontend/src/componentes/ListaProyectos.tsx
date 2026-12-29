/**
 * Lista de proyectos. Solo dibuja lo que recibe: no pide datos ni guarda estado.
 */
import type { Proyecto } from "../tipos";

/** Datos que recibe el componente (en React se llaman "props"). */
interface PropiedadesListaProyectos {
  proyectos: Proyecto[];
}

/** Muestra un aviso si no hay proyectos, o la lista con el nombre de cada uno. */
export function ListaProyectos({ proyectos }: PropiedadesListaProyectos) {
  if (proyectos.length === 0) {
    return <p>Todavía no hay proyectos.</p>;
  }

  return (
    <ul>
      {proyectos.map((proyecto) => (
        // `key` ayuda a React a saber cuál elemento es cuál cuando la lista cambia.
        <li key={proyecto.id}>{proyecto.nombre}</li>
      ))}
    </ul>
  );
}
