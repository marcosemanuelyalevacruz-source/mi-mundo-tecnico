/**
 * Componente principal: arma la pantalla de proyectos.
 *
 * Pide los datos al hook `useProyectos` y decide qué mostrar según el estado:
 * cargando, error o la lista.
 */
import { useProyectos } from "../hooks/useProyectos";
import { FormularioCrear } from "./FormularioCrear";
import { ListaProyectos } from "./ListaProyectos";
import { MensajeError } from "./MensajeError";

export function App() {
  const { proyectos, cargando, errorLista, recargar, crear, renombrar, eliminar } =
    useProyectos();

  return (
    <main>
      <h1>Mi Mundo Técnico</h1>
      <h2>Proyectos</h2>

      <FormularioCrear alCrear={crear} />

      {cargando && <p>Cargando proyectos…</p>}

      {errorLista !== null && (
        <div>
          <MensajeError mensaje={errorLista.message} />
          <button type="button" onClick={() => void recargar()}>
            Reintentar
          </button>
        </div>
      )}

      {!cargando && errorLista === null && (
        <ListaProyectos proyectos={proyectos} alRenombrar={renombrar} alEliminar={eliminar} />
      )}
    </main>
  );
}
