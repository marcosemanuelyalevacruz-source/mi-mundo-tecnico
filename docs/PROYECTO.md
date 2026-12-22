# Mi Mundo Técnico

## Problema

Hoy mis apuntes, descargas y proyectos están repartidos en Descargas, Documentos y otras carpetas: son unos 100 archivos, algunos de años anteriores, y si no recuerdo el nombre exacto encontrar uno me toma hasta una hora. Entre ellos hay información de escuelas, entrevistas y páginas web descargadas, y la de mayor valor es justo la que más duele perder. Además, retomar un proyecto sin terminar exige revisar archivo por archivo. Este proyecto resuelve el problema de encontrar y retomar información dispersa para estudiantes y docentes con conocimientos de Linux que trabajan solos en su computadora. La app propone una estructura de carpetas para los archivos que el usuario deja en `entrada/`; el usuario la aprueba y, con 100 archivos importados, puede encontrar uno en menos de 5 segundos. Cada proyecto tiene además un Kanban y un resumen para saber hasta dónde se llegó.

## Funcionalidades

### Entrega

1. **Proyecto.** El usuario puede crear un proyecto con nombre único, renombrarlo y eliminarlo escribiendo su nombre para confirmar. Al eliminarlo, el sistema borra solo sus registros de la base de datos y no toca el disco. Al renombrarlo, cambia el nombre en la base de datos; el nombre de la carpeta física no cambia.
2. **Árbol.** Al entrar a un proyecto o carpeta, se muestra su estructura en forma de árbol desplegable. Una carpeta vacía se muestra solo con su nombre.
3. **Importar.** Con agente: el usuario deja archivos en `entrada/`, el agente propone hasta 3 estructuras en árbol, y si el usuario acepta una, el código copia los archivos a `biblioteca/` y los registra; si rechaza las 3, la organiza a mano. Manual: en cualquier momento el usuario puede subir archivos y crear carpetas desde la app, sin pasar por el agente. En ambos casos, un archivo de más de 100 MB se rechaza y los demás se importan.
4. **Kanban.** Cada proyecto tiene un tablero con tres columnas (Pendiente, En proceso, Finalizado). El usuario puede crear, modificar y eliminar tareas y moverlas entre columnas. El tablero muestra "actualizado hace X días" y, desde los 7 días, las semanas sin actualizar.
5. **Resumen.** Al pulsar "Resumir" en un proyecto, el código arma la lista de tareas por columna, el agente redacta el texto y el sistema guarda el resumen como archivo `.md` en `~/MiMundoTecnico/descargas/`. Si el proyecto no tiene tareas, se muestra un diálogo de aviso.
6. **Búsqueda.** El usuario escribe parte de un nombre o de un texto y el sistema muestra el nombre, el proyecto y la carpeta de cada coincidencia, sin distinguir mayúsculas. Por nombre encuentra cualquier archivo; por contenido, solo texto y código.

### Futuro

Repaso (preguntas, formatos, cronómetro y automatización), noticias, información externa, detección de contenido repetido (`hash`), objetivo del proyecto, deshacer y registro de acciones del agente, creación de archivos por el agente, descarga o copia de proyectos al estilo GitHub, descompresión de `.zip` y `.rar`, extracción de texto de PDF y Word, y borrar o renombrar archivos y carpetas desde la app.

## Datos

**Proyecto**

| Campo | Tipo | Obligatorio | Regla | Función que lo usa |
|---|---|---|---|---|
| `id` | entero | sí | Lo asigna el sistema | Todas |
| `nombre` | texto | sí | Único entre proyectos; se limpia antes de usarse como carpeta | Proyecto, Búsqueda |
| `kanban_modificado_en` | fecha y hora | sí | Se inicializa al crear el proyecto y se actualiza ante cualquier cambio del tablero, incluso al borrar la última tarea | Kanban |

**Carpeta**

| Campo | Tipo | Obligatorio | Regla | Función que lo usa |
|---|---|---|---|---|
| `id` | entero | sí | Lo asigna el sistema | Todas |
| `nombre` | texto | sí | Único dentro de la misma carpeta padre; distingue mayúsculas | Árbol, Importar |
| `carpeta_padre_id` | referencia a Carpeta | no | Vacío en la carpeta raíz del proyecto | Árbol, Importar |
| `proyecto_id` | referencia a Proyecto | sí | Proyecto al que pertenece; la carpeta raíz es la que no tiene carpeta padre | Árbol, Búsqueda |

**Archivo**

| Campo | Tipo | Obligatorio | Regla | Función que lo usa |
|---|---|---|---|---|
| `id` | entero | sí | Lo asigna el sistema | Todas |
| `nombre` | texto | sí | Único dentro de la misma carpeta | Árbol, Búsqueda |
| `tipo_archivo` | texto | sí | Una de las extensiones de la lista cerrada | Importar, Búsqueda |
| `tamano_bytes` | entero | sí | No supera 100 MB (configurable) | Importar |
| `carpeta_id` | referencia a Carpeta | sí | Carpeta que contiene el archivo | Árbol, Búsqueda, Importar |
| `ruta_relativa` | texto | sí | Dentro de `biblioteca/`; nunca absoluta ni con `..` | Importar, Búsqueda |

**Tarea**

| Campo | Tipo | Obligatorio | Regla | Función que lo usa |
|---|---|---|---|---|
| `id` | entero | sí | Lo asigna el sistema | Kanban |
| `proyecto_id` | referencia a Proyecto | sí | Proyecto al que pertenece | Kanban, Resumen |
| `nombre` | texto | sí | No vacío; puede repetirse | Kanban, Resumen |
| `columna` | texto | sí | Pendiente, En proceso o Finalizado | Kanban, Resumen |

**Propuesta del agente (dato temporal, no se guarda en la base de datos):** número de intento (de 1 a 3), estado (pendiente, aceptada o rechazada) y estructura propuesta. Solo lo que el usuario acepta se guarda como Carpeta y Archivo.

## SPEC

**Objetivo:** El proyecto ayuda a organizar archivos dispersos y a encontrar cualquiera de ellos en menos de 5 segundos, con 100 archivos importados. Un agente propone estructuras de carpetas que el usuario aprueba. Cada proyecto tiene un Kanban y un resumen para retomarlo.

**Usuario:** Estudiantes y docentes con conocimientos de Linux que trabajan solos en su computadora.

**Funcionalidades:**

- **Árbol:** Al entrar a un proyecto o carpeta, se muestra una estructura de árbol desplegable; una carpeta vacía muestra solo su nombre.
- **Proyecto:** El usuario puede crear un proyecto con nombre único, renombrarlo y eliminarlo escribiendo su nombre para confirmar. El sistema lo borra solo en la base de datos, sin tocar el disco.
- **Importar con agente:** El usuario deja archivos en `entrada/`; el agente propone hasta 3 estructuras en árbol; si el usuario acepta una, el código copia los archivos a `biblioteca/` y los registra; si rechaza las 3, la organiza a mano.
- **Importar manual:** En cualquier momento el usuario puede subir archivos y crear carpetas desde la app, sin pasar por el agente.
- **Límite de tamaño:** En ambos casos, un archivo de más de 100 MB se rechaza y los demás se importan.
- **Kanban:** Tres columnas (Pendiente, En proceso, Finalizado) para crear, modificar y eliminar tareas, moverlas entre columnas, y un indicador de cuánto tiempo pasó sin actualizar.
- **Resumen:** Al pulsar resumir en un proyecto, la app lee el Kanban, el agente redacta el texto y el sistema guarda el resumen como archivo `.md` en `~/MiMundoTecnico/descargas/`. Si no hay tareas, muestra un diálogo.
- **Búsqueda:** El usuario escribe parte de un nombre o de un texto y, con 100 archivos importados, el sistema muestra en menos de 5 segundos nombre, proyecto y carpeta de cada coincidencia, sin distinguir mayúsculas. Por nombre encuentra cualquier archivo; por contenido, solo texto y código (no PDF, Word ni imágenes).

**Restricciones:**

- La lista de extensiones aceptadas es: txt, md, py, js, ts, java, c, cpp, html, css, json, sql, sh, pdf, doc, docx, png, jpg, jpeg, zip, rar.
- El nombre de la carpeta física no cambia al renombrar un proyecto.
- El agente solo lee `entrada/` y solo propone; nada se copia sin la aprobación del usuario.
- Proponer estructura no más de 3 veces si es rechazada.
- Los archivos importados se copian, no se mueven.
- Al eliminar un proyecto no se modifica ningún archivo del disco, y se confirma la eliminación escribiendo el nombre.
- No debe haber nombres duplicados en la misma carpeta.
- Si el resumen falla, se entrega el resumen sin redacción.
- Las claves de las API deben permanecer en `.env`, nunca en el código.
- Uso de `ruta_relativa` sin `..` ni rutas absolutas.
- La app es local y el servidor escucha solo en 127.0.0.1.
- El agente y la app no pueden descomprimir ni leer los archivos `.zip` y `.rar`.
- El nombre del proyecto se limpia antes de usarse como carpeta.
- El agente nunca borra ni ejecuta código de los proyectos.

**Tecnología:**

- Decidido: Linux, React con TypeScript, backend con Node.js y TypeScript, y SQLite.
- Pendiente: los paquetes concretos y el modelo de IA.
- El agente de la app necesita conexión a internet. La app local es un servidor web que funciona en la computadora, sin necesidad de un hosting para su uso.

## Prompt profesional

### Rol

Sos mi asistente de desarrollo. Mi nivel de TypeScript es básico: leo código simple, pero me cuesta entender las rutas del servidor (GET y POST) y las llamadas desde el frontend. Explicalas siempre la primera vez que aparezcan; en el resto, sé breve.

### Contexto

Vas a construir Mi Mundo Técnico, una app local para Linux que organiza archivos dispersos, permite encontrarlos en segundos y ayuda a retomar proyectos con un Kanban y resúmenes. El documento completo es tu fuente de verdad: si algo de este prompt la contradice, preguntame. Vos sos el asistente de desarrollo; el agente de la app es otro componente que construirás.

### Objetivo

Construí la app por etapas, en el orden indicado, hasta que: con 100 archivos importados la búsqueda responda en menos de 5 segundos, el agente proponga estructuras que el usuario pueda aprobar y cada proyecto tenga Kanban y Resumen.

### Tecnología

Usá React con TypeScript en el frontend, Node.js con TypeScript en el backend y SQLite como base de datos, sobre Linux.

### Orden de construcción

1) Proyectos y árbol, 2) búsqueda por nombre, 3) agente propone y el usuario aprueba, 4) Kanban, 5) Resumen, 6) búsqueda por contenido.

### Cómo debe ser el código

- No repetir código.
- Evitar el code smell.
- Evitar el spaghetti code.
- Código documentado.
- Manejo de errores.
- Validaciones de rutas.
- TypeScript estricto, sin `any`, y pruebas automáticas por funcionalidad.

### Forma de trabajo

Siempre tenés que preguntarme si acepto la propuesta o idea antes de seguir avanzando. Trabajá una etapa por vez: plan, aprobación, construcción, cómo verificarla y pausa. Si no estás seguro de un paquete o función, decilo y verificá la documentación oficial. Antes de cada acción, explicá riesgos, pros y contras. Al terminar cada etapa, hacéme dos preguntas para comprobar que entendí lo construido.

### Restricciones

- Respetá todas las restricciones de la SPEC; ante duda, preguntá.
- No eliminar funciones o código sin permiso del usuario.
- No instales ni agregues ningún paquete sin mi aprobación, y explicá para qué sirve.
- No avanzar con el proyecto antes de haber aprobado el plan.
- No modificar archivos no pedidos o no aprobados.

### Formato de respuestas

Respuestas en formato Markdown, incluyendo el plan, riesgos, pros y contras. Todo debe ser respondido en español.

## Challenge de validación

| Qué validar | Cómo comprobarlo | Resultado esperado |
|---|---|---|
| Límite de tamaño | Importar un archivo de 100 MB y otro de 101 MB en la misma carpeta | El de 101 MB se rechaza con un mensaje; el de 100 MB y los demás se importan |
| Rutas fuera de la zona | Crear una carpeta llamada `../../prueba` | Se rechaza o se limpia el nombre; no aparece nada fuera de `biblioteca/` |
| Servidor solo local | Desde otro dispositivo de la red, abrir la dirección IP de la PC con el puerto del servidor; desde la PC, abrir `http://127.0.0.1:<puerto>` | Desde el otro dispositivo no conecta; desde la PC sí |
| Seguridad de claves | Revisar que Git ignore `.env`, que exista `.env.example` con datos falsos y buscar una clave de prueba en todo el proyecto | La clave no aparece en ningún archivo versionado |
| Archivos comprimidos | Importar un `.zip` y un `.rar` | Se guardan sin descomprimir ni leer su interior; el archivo queda idéntico al original |
| Eliminación de un proyecto | Eliminar un proyecto existente "X"; probar también con un nombre mal escrito | Pide escribir el nombre; al escribirlo bien se elimina de la app y el disco queda intacto; con un nombre mal escrito no se elimina nada |
| Resumen con tareas | Pulsar Resumir en un proyecto con tareas | Se guarda un `.md` redactado por el agente en `~/MiMundoTecnico/descargas/` |
| Resumen sin tareas | Pulsar Resumir en un proyecto sin tareas | Aparece un diálogo de aviso y no se crea ningún archivo |
| Falla del modelo | Con tareas, desconectar internet y pulsar Resumir | Se guarda un `.md` con la lista de tareas por columna, sin redacción, y un aviso |
| Importación con agente | Dejar archivos en `entrada/` y aceptar la estructura propuesta | Los archivos aparecen en `biblioteca/` y los originales siguen en `entrada/` |
| Propuestas del agente | Rechazar tres propuestas seguidas | Tras la tercera se ofrece organizar a mano; no se copia nada sin aprobación |
| Búsqueda | Importar 100 archivos de prueba, buscar un nombre parcial en mayúsculas y en minúsculas, y medir el tiempo | Aparecen nombre, proyecto y carpeta de cada coincidencia en menos de 5 segundos |
| Árbol | Entrar a un proyecto y a una carpeta vacía | Se ve la estructura desplegable; la carpeta vacía muestra solo su nombre |
| Tareas del Kanban | Crear, modificar, eliminar y mover tareas entre columnas | Los cambios se ven al instante y quedan guardados |
| Indicador del Kanban | Mirar el tablero después de varios días sin tocarlo | Muestra "actualizado hace X días" y, desde los 7 días, las semanas sin actualizar |
| Fecha del Kanban | Eliminar la última tarea de un proyecto | La fecha de última modificación se actualiza y no se pierde |
| Nombres duplicados | Crear en la misma carpeta otra carpeta o archivo con el mismo nombre | Aparece un diálogo y no se crea el duplicado |
| Persistencia | Crear proyectos, carpetas y archivos, y cerrar y reabrir la app | Todo sigue guardado |
| Renombrar un proyecto | Renombrarlo desde la app y aceptar el diálogo | Cambia el nombre en la base de datos; el nombre de la carpeta física no cambia |
| Extensión no permitida | Subir un archivo con una extensión fuera de la lista | Se rechaza y no se sube |
| Revisión del código | Buscar `any` en el código, correr las pruebas y revisar repeticiones | No hay ningún `any`, todas las pruebas pasan y no hay código duplicado |
