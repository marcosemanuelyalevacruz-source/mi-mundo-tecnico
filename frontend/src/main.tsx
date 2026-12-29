/**
 * Punto de entrada del frontend: le dice a React dónde dibujar la aplicación.
 *
 * `index.html` tiene un `<div id="raiz">` vacío; React llena ese div con lo
 * que dibuja el componente `App`.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./componentes/App";

const contenedor = document.getElementById("raiz");
if (contenedor === null) {
  throw new Error('No se encontró el elemento con id "raiz" en index.html.');
}

// StrictMode solo actúa en desarrollo: ejecuta algunos pasos dos veces para
// destapar errores. Por eso, al desarrollar, la lista se pide dos veces al abrir la página.
createRoot(contenedor).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
