/**
 * Tipos que describen lo que el servidor envía y recibe.
 *
 * Son un "contrato" con la API del paso 4 (ver `backend/src/servidor/respuestas.ts`):
 * los campos usan `snake_case` igual que la API (decisión 10), sin convertirlos,
 * para que cada dato tenga un solo nombre en toda la aplicación.
 *
 * Este archivo solo contiene tipos: TypeScript los comprueba al compilar y no
 * generan código que se ejecute en el navegador.
 */

/** Un proyecto tal como lo envía el servidor. */
export interface Proyecto {
  id: number;
  nombre: string;
  /** Fecha y hora de la última modificación del Kanban (texto en UTC, por ejemplo "2026-12-28T15:30:00.000Z", según el esquema de la base). */
  kanban_modificado_en: string;
}

/** Cuerpo que envía el servidor en toda respuesta de error: `{"error": {"codigo", "mensaje"}}`. */
export interface CuerpoError {
  error: {
    /** Texto corto y fijo que sirve para decidir qué hacer (por ejemplo `NOMBRE_REPETIDO`). */
    codigo: string;
    /** Explicación para mostrar al usuario. */
    mensaje: string;
  };
}
