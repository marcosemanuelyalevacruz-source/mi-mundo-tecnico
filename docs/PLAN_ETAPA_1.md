# Plan de la etapa 1: Proyectos y árbol

Estado: aprobado el 2026-12-19. Punto de control: 24/12, con los pasos 1 a 3 terminados.

Este plan se trabaja un paso por vez. Antes de escribir código en cada paso, el asistente de desarrollo presenta un plan y espera la aprobación del usuario (ver `AGENTS.md`).

| Paso | Qué se hace | Cómo se verifica | Horas (estimación) |
|---|---|---|---|
| 1 | Repositorio, archivos base y carpetas `~/MiMundoTecnico/` (`entrada`, `biblioteca`, `descargas`) | Estructura creada; `.env` ignorado por Git | 1 a 2 |
| 2 | Función `limpiarNombre`: convierte el nombre de un proyecto en un nombre de carpeta seguro (sin `/`, sin `..`, sin caracteres especiales) | Pruebas: un caso correcto, un caso inválido (por ejemplo `../../x`) y un caso límite (por ejemplo vacío o 255 caracteres) | 1 a 2 |
| 3 | Base de datos SQLite: Proyecto y Carpeta | Los datos se guardan y persisten al reiniciar | 3 a 4 |
| 4 | Servidor: crear, listar, renombrar y eliminar proyecto, solo en 127.0.0.1 | Eliminar exige escribir el nombre; no conecta desde otro equipo | 4 a 5 |
| 5 | Frontend: lista de proyectos y formularios | Se ve y se opera desde el navegador | 4 a 5 |
| 6 | Árbol desplegable | Una carpeta vacía muestra solo su nombre | 4 a 5 |
| 7 | Importación manual | Rechaza más de 100 MB o una extensión no permitida; copia a `biblioteca/` | 6 a 8 |

Si el tiempo aprieta, lo primero que se recorta es el paso 7 y después el paso 6.

## Reglas que aplican a todos los pasos

- Respetar las restricciones de `SPEC.md`.
- Nombres de variables, funciones y comentarios en español.
- No agregar paquetes sin aprobación del usuario.
- Cada paso termina con dos preguntas de comprensión al usuario.
