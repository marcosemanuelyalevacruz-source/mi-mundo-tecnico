# Plan de la etapa 1: Proyectos y árbol

Estado al 2026-12-30. Entrega: 31/12.

Este plan se trabaja un paso por vez. Antes de escribir código en cada paso, el asistente de desarrollo presenta un plan y espera la aprobación del usuario (ver `AGENTS.md`). Cada paso empieza en una sesión nueva.

| Paso | Qué se hace | Cómo se verifica | Estado |
|---|---|---|---|
| 1 | Repositorio, archivos base y carpetas `~/MiMundoTecnico/` (`entrada`, `biblioteca`, `descargas`, `datos`) | Estructura creada; `.env` ignorado por Git | Hecho |
| 2 | Función `limpiarNombre` (nombre de proyecto a nombre de carpeta seguro) | Un caso correcto, uno inválido y uno límite | Hecho (incluye el TP de refactoring) |
| 3 | Base de datos SQLite con `node:sqlite`: `proyecto` y `carpeta` | Los datos se guardan y persisten al reiniciar | Hecho |
| 4 | Servidor Express: crear, listar, renombrar y eliminar proyecto, solo en `127.0.0.1` | Eliminar exige escribir el nombre; no conecta desde otro equipo | Hecho (desde el celular no conecta; desde la PC sí) |
| 5 | Frontend en React con TypeScript: lista de proyectos y formularios | Se ve y se opera desde el navegador | En curso: lista, crear y renombrar hechos y probados a mano; falta eliminar (`DialogoEliminar`) |
| 6 | Árbol desplegable | Una carpeta vacía muestra solo su nombre | Recorte probable |
| 7 | Importación manual | Rechaza más de 100 MB o una extensión no permitida; copia a `biblioteca/` | Recorte probable |

Si el tiempo aprieta, lo primero que se recorta es el paso 7 y después el paso 6.

## Calendario

- 29/12: paso 5.
- 30/12: terminar el paso 5 (eliminar), README, pruebas del Challenge y `push`.
- 31/12: margen y entrega.

## Reglas que aplican a todos los pasos

- Respetar las restricciones de `SPEC.md` y las decisiones de `docs/DECISIONES.md`.
- Nombres de variables, funciones y comentarios en español.
- No agregar paquetes sin aprobación del usuario.
- Cada paso termina con dos preguntas de comprensión al usuario.

## Para el paso 5 (frontend)

- El servidor no envía cabeceras CORS y valida la cabecera `Host` por nombre (decisión 73): el frontend necesita un proxy de desarrollo o ser servido por el mismo servidor.
- Los campos de la API usan `snake_case` (por ejemplo `kanban_modificado_en`).
