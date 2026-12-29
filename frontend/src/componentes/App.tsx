/**
 * Componente principal: arma la pantalla de proyectos.
 *
 * Pide los datos al hook `useProyectos` y decide qué mostrar según el estado:
 * cargando, error o la lista.
 */
import { useProyectos } from "../hooks/useProyectos";
import { ListaProyectos } from "./ListaProyectos";

export function App() {
  const { proyectos, cargando, errorLista, recargar } = useProyectos();

  return (
    <main>
      <h1>Mi Mundo Técnico</h1>
      <h2>Proyectos</h2>

      {cargando && <p>Cargando proyectos…</p>}

      {/* `role="alert"` hace que un lector de pantalla anuncie el error al aparecer. */}
      {errorLista !== null && (
        <div role="alert">
          <p>{errorLista.message}</p>
          <button type="button" onClick={() => void recargar()}>
            Reintentar
          </button>
        </div>
      )}

      {!cargando && errorLista === null && <ListaProyectos proyectos={proyectos} />}
    </main>
  );
}
