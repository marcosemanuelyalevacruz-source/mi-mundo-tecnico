/**
 * Mensaje de error para mostrar al usuario.
 *
 * Lo usan la pantalla principal (error al cargar la lista) y cada formulario
 * (error al crear, renombrar o eliminar), así el aspecto y el aviso a los
 * lectores de pantalla están en un solo lugar.
 */

/** Datos que recibe el componente. */
interface PropiedadesMensajeError {
  /** Texto a mostrar, normalmente el `message` de un `ErrorApi`. */
  mensaje: string;
}

export function MensajeError({ mensaje }: PropiedadesMensajeError) {
  // `role="alert"` hace que un lector de pantalla anuncie el error apenas aparece.
  return <p role="alert">{mensaje}</p>;
}
