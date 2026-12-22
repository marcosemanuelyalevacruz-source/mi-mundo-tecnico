# Registro de decisiones: Mi Mundo Técnico

Última actualización: 2026-11-20

Este archivo registra **qué se decidió, por qué y qué riesgo trae**. Si una decisión cambia, no se borra: se agrega una línea nueva indicando el cambio y la fecha.

## 1. Decisiones cerradas

| # | Decisión | Por qué | Riesgo o consecuencia |
|---|---|---|---|
| 1 | App local, un solo usuario, en Linux. Sin login. El servidor escucha solo en `127.0.0.1`. | Menos superficie de ataque y menos complejidad. | Si el servidor escuchara en otra interfaz, otros equipos de la red podrían acceder a los archivos. |
| 2 | Stack: React con TypeScript, Node.js y SQLite. | App local de un usuario; los tipos de TypeScript actúan como contrato frente al código generado por IA; SQLite no requiere servidor. | SQLite admite una sola escritura a la vez. Mitigación: aislar el acceso a datos en un único módulo. |
| 3 | Los archivos se **copian** (no se mueven). Dos zonas: `entrada/` (el agente solo lee) y `biblioteca/` (lo aprobado). | Evita perder el original. | Una copia en el mismo disco no es un respaldo. Se recomienda un respaldo externo. |
| 4 | El agente **propone**, el usuario **aprueba**. Máximo 3 propuestas; después el usuario arma la organización a mano. El registro de acciones y deshacer pasan a Futuro (decisión 23). | Evita reorganizaciones erróneas y ciclos sin fin con costo. | Si la app se cierra durante una propuesta, esa propuesta se pierde (depende de la decisión pendiente sobre la entidad Propuesta). |
| 5 | El modelo de IA solo **sugiere texto**. El **código de la app** copia, crea carpetas y registra. El agente nunca borra ni ejecuta código de los proyectos. | Separa quien decide de quien ejecuta. | Hay que validar toda ruta (sin `../`) antes de ejecutar. |
| 6 | Eliminar un proyecto borra **solo sus registros en la base**. **No se modifica ningún archivo del disco.** Se confirma escribiendo el nombre del proyecto. | Decisión del usuario: la app no toca el disco al eliminar. | Quedan copias huérfanas en `biblioteca/`. Si se crea otro proyecto con el mismo nombre, no deben mezclarse ni sobrescribirse. |
| 7 | Tipos admitidos: texto, código, documentos (PDF y Word, por ser el material habitual de la cátedra) e imágenes. `.zip` y `.rar` se guardan **sin descomprimir** y el agente no los lee. Máximo 100 MB **por archivo**, configurable. El archivo que supera el límite se rechaza solo a él; el resto se importa. | Descomprimir archivos no confiables permite ataques (zip slip, zip bomb). | Se valida el tipo por contenido, no solo por extensión. Limitación aceptada el 2026-11-18: la búsqueda y la clasificación por contenido no leen PDF ni Word. |
| 8 | El nombre de una carpeta es único **dentro de la misma carpeta padre**. Se distinguen mayúsculas y minúsculas. | Decisión del usuario, coherente con Linux. | En sistemas que no distinguen mayúsculas, "Mate" y "mate" chocarían. |
| 9 | Un "tema" de repaso es un **archivo**, no una carpeta. | Una carpeta puede contener contenido mal ubicado. | Solo se podrán repasar archivos de texto. |
| 10 | Convención de nombres de campos: `snake_case`, sin tildes ni eñes (`fecha_creacion`, `tamano_bytes`). | Legibilidad y consistencia. | Ninguno relevante. |
| 11 | Alcance congelado: lista **Entrega** y lista **Futuro**. Nada pasa de Futuro a Entrega sin sacar otra cosa y sin confirmación escrita. | Evita que el alcance crezca de a poco. | Requiere disciplina. |
| 12 | El repaso completo pasa a **Futuro**. | El tiempo disponible no alcanza. | El problema deja de cubrir la parte de estudio. |
| 13 | La detección de contenido repetido entre formatos queda en **Futuro**. | Costo alto. | El usuario puede tener información duplicada. |
| 14 | En vez de un diálogo de 10 segundos al cerrar, el Kanban muestra un indicador "actualizado hace X días". Desde los 7 días muestra las semanas sin actualizar. | Una app web no puede interceptar de forma fiable el apagado, y la espera obligatoria molesta. | El aviso depende de que el usuario abra el proyecto. |
| 15 | Las unidades del Kanban se llaman **tareas** y las columnas son Pendiente, En proceso y Finalizado. | Un solo término evita confusiones. | Ninguno. |
| 16 | **Resumen:** el código arma la lista de tareas por columna y la IA redacta el texto. Se guarda como `.md` en `~/MiMundoTecnico/descargas/`, una zona administrada por la app que el agente no lee. Si el Kanban no tiene tareas, se muestra un diálogo de aviso. | La IA no decide qué se logró; solo redacta. | Depende del modelo de IA (ver pendientes). |
| 17 | **Importar** tiene dos caminos: con agente (`entrada/` → propuesta → aprobación → copia) y manual (subir desde la app, crear carpetas, mover archivos). | Con muchos archivos conviene el agente; con pocos, a mano. | La organización manual es una funcionalidad completa y consume tiempo. |
| 18 | **Árbol:** una carpeta vacía se muestra solo con su nombre. | Decisión del usuario. | Ninguno. |
| 19 | **Búsqueda** por nombre parcial **y** por contenido (solo texto y código; sin imágenes, PDF ni Word). Orden de recorte: si el **15/12** la búsqueda por contenido y el Resumen no están terminados, salen de la entrega en ese orden. La búsqueda por nombre y el Árbol no se tocan. | El usuario quiere ambas; el recorte protege la entrega. | La entrega vence el 31/12 y las otras materias compiten por el tiempo. |
| 20 | **Fallo del modelo:** si el modelo falla o no hay conexión, el Resumen entrega igual la lista armada por el código, sin redacción y con un aviso. | La función útil no depende de la IA. | Falta definir el comportamiento de la propuesta de Importar (ver pendientes). |
| 21 | **El resumen no se guarda en la base de datos.** Solo existe como archivo `.md` en `~/MiMundoTecnico/descargas/`. La entidad Proyecto no tiene campo `resumen`. | Con muchos proyectos que cambian, un resumen guardado queda obsoleto. | La app no rastrea los resúmenes generados: cada uno debe llevar proyecto y fecha en el nombre y no sobrescribir otro. |
| 22 | **`hash` pasa a Futuro.** La entidad Archivo no lo incluye. | Ninguna funcionalidad aprobada lo necesita. | Dos archivos idénticos importados dos veces no se detectan. |
| 23 | **`objetivo` del proyecto y deshacer/registro de acciones pasan a Futuro.** | Ninguna funcionalidad aprobada los usa; los originales siguen en `entrada/`. | Una importación aceptada no se puede revertir con un botón: hay que corregirla a mano. |
| 24 | **Borrar y renombrar archivos o carpetas no entran en la entrega.** Ni la app ni el agente lo hacen. | Ahorra alcance. | Si el usuario modifica `biblioteca/` desde fuera de la app, la base y el disco quedan desincronizados: el árbol y la búsqueda mostrarían archivos que ya no existen. |
| 25 | **La entidad Propuesta no se guarda en la base.** Es un dato temporal en memoria (intento de 1 a 3, estado y estructura propuesta); solo lo aceptado se guarda como Carpeta y Archivo. | Con deshacer y registro en Futuro, nada exige que persista. | Si la app se cierra durante una propuesta, esa propuesta se pierde. |
| 26 | **La fecha del Kanban vive en Proyecto** (`kanban_modificado_en`, fecha y hora). Se inicializa al crear el proyecto y se actualiza ante cualquier cambio del tablero, incluso al borrar la última tarea. `fecha_creacion` se elimina. | Borrar la última tarea no debe hacer perder la fecha. | El código debe actualizarla en toda operación del tablero. |
| 27 | **Carpeta lleva `proyecto_id`** y Proyecto no tiene `carpeta_raiz_id`. La carpeta raíz de un proyecto es la que tiene ese `proyecto_id` y no tiene carpeta padre. | La Búsqueda necesita el proyecto de cada resultado, y así el dato no se representa de dos formas. | Hay que asegurar que cada proyecto tenga exactamente una carpeta raíz. |
| 28 | `ruta_relativa` es relativa a `biblioteca/`, nunca absoluta. | Si la carpeta se mueve o cambia el usuario del sistema, los registros siguen válidos, y se evita escribir fuera de la zona permitida. | Debe validarse (sin `..`, sin ruta absoluta) en toda operación con archivos. |
| 29 | **Carpeta física de cada proyecto:** se llama `nombre-id` (por ejemplo `matematicas-12`) dentro de `biblioteca/`. El nombre se limpia (sin `/`, sin `..`, sin caracteres especiales). | Legible en el explorador y única aunque haya dos proyectos con el mismo nombre. | Un nombre escrito por el usuario nunca se usa tal cual como ruta. Si el proyecto se renombra, el nombre físico puede quedar distinto (decisión 30). |
| 30 | **Renombrar un proyecto cambia solo la base de datos** (el nombre del proyecto y el de su carpeta raíz lógica). El nombre de la carpeta física no cambia nunca. | Renombrar la carpeta física obligaría a reescribir la `ruta_relativa` de todos los archivos y contradice la decisión 24. | El nombre físico puede quedar distinto del actual. Cambiarlo en el explorador de archivos es responsabilidad del usuario y desincroniza la base. |
| 31 | **Al crear un proyecto, el sistema crea automáticamente su carpeta raíz con el mismo nombre.** | Un solo nombre evita que se desincronicen. | Si se renombra el proyecto, el nombre de la carpeta raíz lógica cambia con él. |
| 32 | **Primera etapa de construcción: la biblioteca** (proyectos, carpetas, árbol e importación manual). | Las demás funciones (búsqueda, agente, Kanban) necesitan datos importados para poder verificarse. | Si la biblioteca se atrasa, todo lo demás se atrasa. |
| 33 | **En cada etapa, el asistente de desarrollo presenta un plan y espera la aprobación del usuario antes de escribir código.** | Un plan aprobado evita construir sobre malentendidos. | Cada etapa requiere un paso de revisión del usuario. |
| 34 | **El backend también se escribe en TypeScript** (frontend y backend). | Los tipos actúan como contrato frente al código generado por IA y se usa un solo lenguaje. | Curva de aprendizaje algo mayor. |
| 35 | **Orden de construcción aprobado:** 1 biblioteca y árbol, 2 búsqueda por nombre, 3 agente propone y el usuario aprueba, 4 Kanban, 5 Resumen, 6 búsqueda por contenido. | Lo que se recorta el 15/12 queda para el final. | Si la etapa 1 se atrasa, se atrasa todo. |
| 36 | **Lista cerrada de extensiones:** `txt`, `md`, `py`, `js`, `ts`, `java`, `c`, `cpp`, `html`, `css`, `json`, `sql`, `sh`, `pdf`, `doc`, `docx`, `png`, `jpg`, `jpeg`, `zip`, `rar`. | Reduce la superficie de ataque y define qué se puede importar. | Cualquier otra extensión se rechaza. Se valida también por contenido. |
| 37 | **Alcance de la búsqueda:** por **nombre** se encuentra cualquier tipo de archivo; por **contenido** solo texto y código (no PDF, Word ni imágenes). | El texto de PDF y Word requeriría extracción, que queda en Futuro. | El material de cátedra en PDF y Word solo se encuentra por nombre. |
| 38 | **Vocabulario:** `biblioteca/` nombra solo la carpeta; la etapa 1 se llama "Proyectos y árbol"; el software de terceros se llama "paquetes". | Un mismo término con tres significados confunde a un agente. | El documento debe actualizarse con estos términos. |
| 39 | **Idioma del código:** español, tanto en nombres como en comentarios. | Mejor comprensión del usuario; coincide con los campos de la base. | Mezcla con términos técnicos en inglés (por ejemplo `any`). |
| 40 | **Nombres de los agentes:** en todo el documento, "asistente de desarrollo" es Cursor o Claude Code, y "agente de la app" es el componente que propone estructuras y redacta. | Evita ambigüedad. | Deben usarse siempre esos dos nombres. |
| 41 | **Las clases terminaron:** el documento ya no se usa en una clase y todo vence el 31/12. | Confirmado por el usuario el 2026-12-02. | Ya no hay apoyo de clases para construir: el plan y la validación dependen del propio documento. |
| 42 | **Al terminar cada etapa, el asistente de desarrollo hace dos preguntas de comprensión al usuario.** Explica siempre la primera vez que aparece una ruta del servidor (GET o POST) o una llamada desde el frontend. | El usuario tiene nivel básico de TypeScript y no puede avisar de lo que no sabe que no entendió. | Respuestas más largas al inicio de cada etapa. |
| 43 | **El documento `PROYECTO.md` queda aprobado** por el usuario (2026-12-15), incluido el Problema. | Contiene las seis secciones pedidas por la consigna. | Si el docente confirma un alcance menor ("solo entregar el agente"), el documento sigue valiendo como diseño completo y las demás funciones pasan a Futuro. |
| 44 | **Punto de control del recorte: 22/12** (reemplaza el 15/12 de la decisión 19). | El 18/12 ya no es realista: todavía no hay código. | Quedan unos 9 días hasta el 31/12 para probar y entregar. |
| 45 | **El usuario rechaza la entrega mínima** (2026-12-19) y mantiene el alcance completo, con más dedicación. | Quiere construir más que el mínimo. | Riesgo: el docente pidió "solo el agente" y la etapa 1 no incluye ningún agente. Se propone reordenar (agente primero), no reducir. |
| 46 | **Se empieza por la etapa 1, "Proyectos y árbol"** (el usuario eligió este orden el 2026-12-19). | La actividad de Refactoring y Tests pide una funcionalidad ya funcionando; la etapa 1 la entrega antes. | Si "el agente" que pide el docente es el de la app, quedaría sin construir. Pendiente de confirmar con las consignas. |
| 47 | **Estructura del repositorio y plan de la etapa 1 aprobados** (2026-12-19). `AGENTE.md` pasa a `docs/agente-app.md`. | Permite empezar a construir con pasos verificables. | El control del 22/12 exige los pasos 1 a 4 terminados, con pruebas. |
| 48 | **El asistente de desarrollo es Claude Code** (el usuario ya tiene plan pago). | Ya lo tiene disponible. | Verificar que lea `AGENTS.md` y `SPEC.md`, y que `ANTHROPIC_API_KEY` no esté exportada en la terminal. |
| 49 | **Por ahora no se contrata ni configura una clave de API para el agente de la app.** Se desarrolla con un modelo simulado y el modelo real se decide después de confirmar la entrega. | Las actividades y la construcción con Claude Code no la necesitan. | Si el docente espera un agente que llame a un modelo real, habrá que decidirlo antes de la entrega. |
| 50 | **El primer TP será Refactoring y tests**, aplicado a la función `limpiarNombre` (paso 2 del plan). | Coincide con el plan y la función es chica y fácil de probar. | Requiere que Claude Code lea `AGENTS.md` (verificar con `/context all`). |
| 51 | **Punto de control: 24/12**, con los pasos 1 a 3 terminados (reemplaza el 22/12 de la decisión 44). | Los pasos 1 y 2 no empezaron por el problema de autenticación de Git. | Quedan 7 días para servidor, frontend, README y pruebas; árbol e importación manual son lo primero que se recorta. |
| 52 | **El problema de autenticación de Git se resuelve con ayuda de Claude Code**, con reglas: un comando por vez, sin leer tokens ni claves, y sin forzar el push sin aprobación. | El usuario lleva horas con el error. | Un agente con acceso a la terminal puede ejecutar comandos destructivos; hay que leer cada permiso. |
| 53 | **El plan de la etapa 1 vive en el repositorio** como `docs/PLAN_ETAPA_1.md`. | Claude Code no ve esta conversación: "el paso 2 del plan" debe estar escrito en un archivo. | Hay que mantener el archivo actualizado. |
| 54 | **Archivos de instrucciones en la raíz del repositorio:** `AGENTS.md`, `SPEC.md` y `CLAUDE.md` (con la línea `@AGENTS.md`). En `docs/`: `PROYECTO.md`, `DECISIONES.md`, `PLAN_ETAPA_1.md` y `agente-app.md`. | Claude Code carga los archivos de memoria desde la carpeta donde se abre el proyecto. | Hay que abrir VS Code en la carpeta del repositorio. Un archivo que junte SPEC, Prompt y Challenge repetiría contenido. |

## 2. Entidades de la etapa 1 (aprobadas el 2026-11-20)

- **Proyecto**: `id`, `nombre` (único), `kanban_modificado_en`.
- **Carpeta**: `id`, `nombre`, `carpeta_padre_id` (vacío en la carpeta raíz), `proyecto_id`. El nombre es único dentro de la misma carpeta padre.
- **Archivo**: `id`, `nombre`, `tipo_archivo`, `ruta_relativa`, `tamano_bytes`, `carpeta_id`. El nombre es único dentro de la misma carpeta.
- **Tarea** (Kanban): `id`, `proyecto_id`, `nombre`, `columna`.
- **Propuesta**: dato temporal en memoria, no se guarda en la base (decisión 25).

## 3. Estado de las funcionalidades de entrega

| Funcionalidad | Estado |
|---|---|
| Proyecto | Aprobada |
| Búsqueda | Aprobada (con orden de recorte, decisión 19) |
| Árbol | Aprobada (versión consolidada, 2026-11-09) |
| Kanban | Aprobada (versión consolidada, 2026-11-09) |
| Importar | Aprobada (versión consolidada, 2026-11-09) |
| Resumen | Aprobada (versión consolidada, 2026-11-09) |

## 4. Pendientes

| Tema | Qué falta decidir |
|---|---|
| Modelo de IA | Indefinido por decisión del usuario (2026-12-15). Provisional: API de Claude (Sonnet 5.5 o un modelo menor), facturada aparte de la suscripción; verificar costos y fijar un límite de gasto. Propuesta: desarrollar contra una interfaz con un modelo simulado y decidir el modelo real antes del 22/12. El contenido de los archivos sale al proveedor. |
| Fallo del modelo en Importar | Qué hace la propuesta del agente si el modelo falla o no hay conexión (el Resumen ya está resuelto: decisión 20). |
| Entrega | Todo vence el 31/12. Según el usuario (2026-12-15), se entrega el enlace al repositorio con un README.md y una "mini estructura" del funcionamiento del agente; no se pide un sistema complejo. Falta el texto literal de las consignas. La entrega mínima fue rechazada (decisión 45). El 2026-12-19 el usuario aportó una actividad (Refactoring y Tests) que menciona la SPEC y el `AGENTS.md` del proyecto. Hipótesis a confirmar: "el agente" que se entrega podría ser el agente de desarrollo (`AGENTS.md`, `SPEC.md`, skills) y no el agente de la app. |
| TPs adicionales | Títulos recibidos (2026-12-20): diseñar la base de datos (Multiverse), diseñando el backend de mi aplicación, analizar antes de pedir, mejorá el agente y medí tu revisor. Se trabajan de a uno, con la consigna completa de cada uno. |
| Disparo del agente | Idea del usuario: que reaccione solo al llegar archivos a `entrada/`. Recomendación: disparo manual (un comando o botón), porque lo automático es una función nueva con costo y riesgos. Pendiente. |
| `AGENTE.md` | Borrador del usuario recibido el 2026-12-19; faltan ajustes en las seis partes. Recomendación: sin MCP; solo tres herramientas propias de lectura. |
| Nombre del archivo del Resumen | Propuesta: incluir proyecto y fecha, sin sobrescribir. |
| SQLite en Node | Confirmar qué librería o módulo se usará (verificar en la documentación oficial). |
| Horas disponibles | El usuario se compromete a 6 h por día hasta el 31/12 (2026-12-19). Planificar con un 60 %: unas 43 horas útiles (estimación). |

## 5. Fuera de la entrega (Futuro)

Repaso (preguntas, formatos, cronómetro y automatización), noticias, información externa, contenido repetido entre formatos y archivos idénticos (`hash`), objetivo del proyecto, deshacer y registro de acciones del agente, creación de archivos por el agente, descarga o copia de proyectos al estilo GitHub, descompresión de `.zip` y `.rar`, extracción de texto de PDF y Word, borrar y renombrar archivos o carpetas desde la app.
