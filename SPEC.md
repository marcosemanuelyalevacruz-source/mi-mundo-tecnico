# SPEC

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
