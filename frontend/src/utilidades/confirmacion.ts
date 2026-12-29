/**
 * Lógica de la confirmación para eliminar un proyecto.
 *
 * Es una función pura: con los mismos datos devuelve siempre lo mismo y no toca
 * la pantalla ni el servidor. Por eso se prueba sin simular un navegador.
 */

/**
 * Indica si el texto escrito alcanza para habilitar el botón "Eliminar".
 *
 * La comparación es EXACTA, igual que la del servidor (decisión 71): distingue
 * mayúsculas, tildes y espacios, y no recorta ni normaliza nada. Si fuera más
 * permisiva que el servidor, el botón se habilitaría y el servidor respondería 400.
 *
 * El botón es solo una comodidad: quien decide si se borra es el servidor.
 *
 * @param nombreProyecto Nombre del proyecto tal como lo tiene el servidor.
 * @param textoEscrito Lo que el usuario escribió en el cuadro de confirmación.
 * @returns `true` solo si el texto es idéntico al nombre y no está vacío.
 */
export function confirmacionCoincide(nombreProyecto: string, textoEscrito: string): boolean {
  return textoEscrito !== "" && textoEscrito === nombreProyecto;
}
