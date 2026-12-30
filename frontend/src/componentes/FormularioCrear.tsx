/**
 * Formulario para crear un proyecto: un campo de nombre y un botón.
 *
 * No habla con el servidor: recibe por `alCrear` la función que lo hace
 * (viene de `useProyectos`) y solo se ocupa de lo que se ve.
 *
 * No repite las validaciones del servidor: si el nombre no sirve (400) o ya
 * existe (409), muestra el mensaje que envía el servidor y conserva lo escrito
 * para que el usuario lo corrija.
 */
import { type FormEvent, useState } from "react";
import type { ResultadoOperacion } from "../utilidades/ejecutarOperacion";
import { MensajeError } from "./MensajeError";

/** Datos que recibe el componente. */
interface PropiedadesFormularioCrear {
  /** Crea el proyecto con ese nombre. Devuelve si salió bien o el error. */
  alCrear: (nombre: string) => Promise<ResultadoOperacion<unknown>>;
}

export function FormularioCrear({ alCrear }: PropiedadesFormularioCrear) {
  // Lo que el usuario escribió. El campo "lee" este valor y cada tecla lo actualiza:
  // así React siempre sabe qué hay en el campo (se llama campo "controlado").
  const [nombre, setNombre] = useState("");
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  // Mientras se espera al servidor, el botón se desactiva para no enviar dos veces.
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>): Promise<void> {
    // Sin esto, el navegador recargaría la página al enviar el formulario.
    evento.preventDefault();
    if (enviando) {
      return;
    }

    setEnviando(true);
    setMensajeError(null);
    const resultado = await alCrear(nombre);
    setEnviando(false);

    if (resultado.exito) {
      setNombre("");
    } else {
      setMensajeError(resultado.error.message);
    }
  }

  return (
    <form onSubmit={(evento) => void enviar(evento)}>
      <label>
        Nombre del proyecto{" "}
        <input type="text" value={nombre} onChange={(evento) => setNombre(evento.target.value)} />
      </label>{" "}
      <button type="submit" disabled={enviando}>
        {enviando ? "Creando…" : "Crear"}
      </button>
      {mensajeError !== null && <MensajeError mensaje={mensajeError} />}
    </form>
  );
}
