/**
 * Hook `useProyectos`: guarda la lista de proyectos en el estado de React y
 * ofrece las acciones de crear, renombrar y eliminar.
 *
 * Un "hook" es una función de React cuyo nombre empieza con `use`. Permite que
 * un componente tenga memoria (estado) y haga cosas al aparecer (efectos).
 * Este hook concentra todo eso, y así los componentes solo dibujan.
 *
 * Regla de diseño: después de cada acción que sale bien, se vuelve a pedir la
 * lista al servidor en vez de editarla a mano. Es una llamada más, pero la
 * pantalla siempre muestra lo que el servidor tiene.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  crearProyecto,
  eliminarProyecto,
  type ErrorApi,
  listarProyectos,
  renombrarProyecto,
} from "../api/clienteApi";
import type { Proyecto } from "../tipos";
import { ejecutarOperacion, type ResultadoOperacion } from "../utilidades/ejecutarOperacion";

/** Código HTTP de "no existe": el proyecto ya no está en el servidor. */
const ESTADO_NO_ENCONTRADO = 404;

/** Lo que el hook entrega a los componentes. */
export interface UsoProyectos {
  /** Proyectos tal como los tiene el servidor, ordenados por él. */
  proyectos: Proyecto[];
  /** `true` hasta que termina la primera carga de la lista. */
  cargando: boolean;
  /** Error de la última carga de la lista, o `null` si salió bien. */
  errorLista: ErrorApi | null;
  /** Vuelve a pedir la lista (para un botón "Reintentar"). */
  recargar: () => Promise<void>;
  /** Crea un proyecto. Si falla (400, 409...), el resultado trae el error para mostrarlo en el formulario. */
  crear: (nombre: string) => Promise<ResultadoOperacion<unknown>>;
  /** Cambia el nombre de un proyecto. Si el proyecto ya no existe (404), también recarga la lista. */
  renombrar: (id: number, nombre: string) => Promise<ResultadoOperacion<unknown>>;
  /** Elimina un proyecto con el nombre escrito como confirmación. Si ya no existe (404), también recarga la lista. */
  eliminar: (id: number, confirmacion: string) => Promise<ResultadoOperacion<unknown>>;
}

/**
 * Hook de la lista de proyectos. Carga la lista al aparecer el componente que lo usa.
 */
export function useProyectos(): UsoProyectos {
  // `useState` devuelve el valor actual y una función para cambiarlo.
  // Al cambiarlo, React vuelve a dibujar el componente con el valor nuevo.
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<ErrorApi | null>(null);

  // Cuenta las cargas. Si dos se superponen, solo vale la última en empezar:
  // una respuesta lenta y vieja no debe pisar a una más nueva.
  const numeroDeCarga = useRef(0);

  const recargar = useCallback(async (): Promise<void> => {
    numeroDeCarga.current += 1;
    const miNumero = numeroDeCarga.current;

    const resultado = await ejecutarOperacion(listarProyectos);
    if (miNumero !== numeroDeCarga.current) {
      return;
    }
    if (resultado.exito) {
      setProyectos(resultado.valor);
      setErrorLista(null);
    } else {
      setErrorLista(resultado.error);
    }
    setCargando(false);
  }, []);

  // `useEffect` ejecuta código cuando el componente aparece. Con `[recargar]`
  // como segundo argumento, se ejecuta una sola vez (la función no cambia).
  useEffect(() => {
    void recargar();
  }, [recargar]);

  /**
   * Ejecuta una acción sobre un proyecto y, si corresponde, actualiza la lista:
   * - salió bien: la lista cambió, se vuelve a pedir;
   * - 404: otro lado lo borró, se vuelve a pedir para que desaparezca de la pantalla;
   * - cualquier otro error (400, 409...): la lista no cambió, no se pide.
   */
  const ejecutarAccion = useCallback(
    async (operacion: () => Promise<unknown>): Promise<ResultadoOperacion<unknown>> => {
      const resultado = await ejecutarOperacion(operacion);
      if (resultado.exito || resultado.error.estado === ESTADO_NO_ENCONTRADO) {
        await recargar();
      }
      return resultado;
    },
    [recargar],
  );

  const crear = useCallback((nombre: string) => ejecutarAccion(() => crearProyecto(nombre)), [ejecutarAccion]);

  const renombrar = useCallback(
    (id: number, nombre: string) => ejecutarAccion(() => renombrarProyecto(id, nombre)),
    [ejecutarAccion],
  );

  const eliminar = useCallback(
    (id: number, confirmacion: string) => ejecutarAccion(() => eliminarProyecto(id, confirmacion)),
    [ejecutarAccion],
  );

  return { proyectos, cargando, errorLista, recargar, crear, renombrar, eliminar };
}
