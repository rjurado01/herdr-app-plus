# Changes Plus para Herdr

Incluye vista de diff, selección de líneas y envío de comentarios a agentes reconocidos por Herdr en el espacio actual, contexto ampliable, resaltado de sintaxis y consulta de hilos de revisión de GitHub.

## Instalación

### Manual

Copia `mods/changes-plus/` a `~/.config/herdr-app/mods/changes-plus/` **sin sobrescribir una instalación existente**. Para usarlo en un layout personal, configura un bloque con `{"mod": "changes-plus", "props": {"mode": "sidebar"}}`. No modifiques directamente los layouts incluidos con Herdr. La migración desde Better Changes y sus datos aún está pendiente de validación.

Comprueba el mod con `herdr-app check ~/.config/herdr-app/mods/changes-plus`.

### Con un agente

Indícale a tu agente, sustituyendo la URL por la de este repositorio:

```text
Instala solo el mod Changes Plus desde <URL-del-repositorio>, siguiendo
la receta del README. Conserva cualquier preferencia y cambio local.
```

## Funcionalidades

### Changes

- Consulta los archivos modificados, agrupados en **Staged** y **Unstaged**, y filtra la lista por ruta.
- Alterna entre vista de árbol y lista, y prepara o retira archivos del área de preparación individualmente o por grupo.
- Examina diffs en vista unificada o dividida, con resaltado de sintaxis y controles para ampliar o reducir el contexto.
- Las líneas largas se ajustan automáticamente al ancho disponible, sin desplazamiento horizontal. En vista dividida, ambas columnas mantienen alineadas las filas; la selección y la copia conservan el texto original, sin añadir saltos por el ajuste visual.
- Selecciona texto arrastrando; **Ctrl+C** lo copia sin números ni marcadores del diff. Doble clic selecciona una palabra y triple clic una línea. En vista dividida la selección permanece en una sola columna.
- Descarta los cambios de un archivo con confirmación. La operación restaura el archivo desde `HEAD`, incluidos sus cambios preparados; no está disponible para archivos nuevos.
- Abre el archivo del diff en el editor configurado desde su cabecera o con la tecla **E**.

### Comments

- Añade un comentario desde el icono que aparece junto a la línea bajo el cursor o al final del texto seleccionado. Seleccionar texto no abre el comentario automáticamente.
- Envía el comentario y su referencia al agente con **Enviar (Enter)**. Si hay varios agentes en el espacio, permite elegir el destinatario.
- En el engranaje puedes elegir si, después de enviar, se abre la pestaña del agente o se mantiene el diff. Por defecto se abre la del agente. La opción se guarda en `settings.comments.focus_agent_after_send` de `mod.json` y no afecta a **Insertar sin enviar**.
- El envío utiliza `hc send` y requiere que el agente esté disponible.

### Commits

- Consulta el historial de commits y abre el detalle y los archivos modificados de cada uno.
- Crea commits con los cambios preparados y un mensaje.
- Permite modificar el último commit mediante **amend**. Los cambios sin preparar permanecen intactos.

### PR Changes

- Revisa el diff completo del PR abierto de la rama actual, con su base real y su cabecera publicada en GitHub. No incluye cambios locales sin publicar.
- Los archivos se agrupan en **Pending** y **Reviewed**. Usa la casilla de la lista o del diff para marcar/desmarcar un archivo; el contador muestra el progreso.
- Junto al nombre aparece un icono con el número de comentarios vigentes, incluidas respuestas e hilos resueltos; se excluyen hilos desactualizados. Si falla su consulta se muestra un aviso, no un recuento engañoso.
- La **probeta** de Pending oculta o muestra los archivos de tests en ambas secciones, en combinación con el filtro de texto. No modifica su estado de revisión. La opción dura mientras esté abierto el panel.
- El engranaje permite cambiar la expresión regular de tests o restablecerla. Se guarda en `settings.review.test_pattern` de `mod.json`; compara rutas completas sin distinguir mayúsculas. Por defecto detecta carpetas `test(s)`, `spec(s)`, `__tests__`, archivos `.test.*`, `.spec.*`, `.e2e-spec.*`, `test_*.*` y `*_test.*`. Un patrón inválido impide guardar y desactiva la opción de ocultar.
- **Committed** empieza plegado y carga la comparación al desplegarlo. El lápiz junto a **since** permite indicar una rama remota como `origin/develop` solo para el espacio actual. Vacío conserva la detección automática. Usa el último `fetch` y muestra un aviso si la rama no existe o no tiene un ancestro común. No cambia la base de PR Changes.
- Las marcas se guardan localmente en el estado compartido de Herdr, separadas por máquina, repositorio y PR. No modifican el staging ni se envían a GitHub.
- Al refrescar, un archivo cuyo contenido o modo haya cambiado vuelve a pendiente; un commit que solo afecta a otros archivos conserva sus marcas.
- El botón de recarga consulta los nuevos commits del PR. Requiere `gh` autenticado y las revisiones disponibles localmente; no ejecuta `fetch` automáticamente.
- La lista respeta el límite de archivos del mod y avisa si está incompleta.
- PR Review dibuja como máximo 150 filas entre Pending y Reviewed, incluidas las carpetas en vista de árbol. El filtro y la opción de ocultar tests se aplican antes; un aviso indica las filas omitidas.

### PR Comments

- Consulta con `gh` el pull request abierto de la rama actual y muestra sus hilos de revisión sin resolver.
- Conserva los comentarios en memoria al cambiar de pestaña; el botón de recarga vuelve a consultarlos.
- Muestra junto al diff los hilos vigentes que tienen una línea identificable y permite abrir el diff del archivo entre la base y la cabecera del PR.
- Permite responder en el hilo, añadir o quitar una reacción 👍 y resolverlo cuando el usuario tiene permisos en GitHub. La respuesta se publica solo al pulsar **Responder en GitHub**.
- Requiere `gh` autenticado en la máquina del repositorio y los commits del PR disponibles en Git. No hace `fetch` ni incluye comentarios generales del PR. También se puede responder desde el panel inline descrito abajo.

### Comentarios dentro del diff del PR

- Si el último mensaje del hilo es tuyo y GitHub permite modificarlo, **Editar mi último mensaje** carga su texto y **Guardar en GitHub** actualiza ese mensaje, sin crear una respuesta. Antes de guardar se comprueba que siga siendo el último y no haya cambiado. La edición no envía nada al agente; puedes cancelarla. Refresca PR Changes para cargar los permisos y mensajes recientes. No se permite editar desde una vista truncada o un hilo incompleto.

- Pulsa un comentario para abrirlo **debajo de su línea**, con un campo de texto. **Enviar (Enter)** manda el hilo y tu texto al agente; **Responder en GitHub** publica únicamente tu texto como respuesta al hilo.
- Al abrir un hilo, se muestran todos los mensajes cargados, sin modo compacto ni límite de altura en el cuadro. El contenido dispone de desplazamiento horizontal y separadores entre respuestas.
- En el cuadro del diff, **Resolver hilo** lo marca como resuelto en GitHub si tienes permiso. Usa **👍** junto a cada mensaje para añadir o quitar tu reacción; el contador se actualiza tras la confirmación de GitHub.
- Los bloques con lenguaje (`ts`, `js`, `python`, etc.) tienen resaltado léxico, también si el fragmento o la valla Markdown está incompleto. Si no indican lenguaje, se usa la extensión del archivo comentado. Un lenguaje explícito tiene prioridad; si no se reconoce, queda en texto plano. Puedes seleccionar texto, copiarlo con Ctrl/Cmd+C o usar **Copiar** para el bloque completo; el código nunca se ejecuta.
- Un clic sin arrastrar en una línea del PR abre el mismo panel. Si no tiene hilo, ofrece **Crear comentario en el PR**. La publicación comprueba que la PR siga abierta y que su cabecera no haya cambiado.
- Los hilos **OUTDATED** se sitúan en la línea visible más cercana a su número original del archivo actual, con un aviso explícito de ubicación aproximada. No se presentan como coincidencias exactas ni se usa esa aproximación para crear comentarios nuevos.
- Si el archivo sigue existiendo pero ya no tiene diff, se incluye como contexto (`C`) y permite leer/responder el hilo, no crear comentarios sobre ese contexto. Los archivos eliminados no reciben anclajes aproximados.
- Publicar requiere pulsar el botón de GitHub; Enter sigue enviando al agente. No hay reintentos automáticos. Si un envío queda sin confirmar, revisa GitHub antes de repetirlo. Refresca PR Changes para actualizar sus contadores.

## Configuración

### Editor

Abre los ajustes con el **engranaje** de la cabecera de Changes y elige cómo abrir archivos:

- **Neovim**: reutiliza una sesión accesible del espacio; si hay varias, permite elegir una y, si no hay ninguna, abre una nueva.
- **Comando personalizado**: introduce una lista JSON con el ejecutable y sus argumentos. `{archivo}` es obligatorio y `{linea}` es opcional. Por ejemplo:

  ```json
  ["code", "--goto", "{archivo}:{linea}"]
  ```

El comando personalizado se ejecuta **sin shell**, en el equipo local, y no admite archivos de máquinas remotas. Los ajustes se guardan en `~/.config/herdr-app/mods/changes-plus/mod.json`; el propio panel comprueba si el archivo ha cambiado antes de sobrescribirlo.

### Atajo de Changes

En los ajustes de Changes Plus, introduce una combinación como `alt-g` o
`ctrl-shift-f8` y pulsa **Guardar**. Se aplica únicamente al layout activo
y modifica su sección en `~/.config/herdr-app/keys.json`; no sustituye otros
atajos existentes. Si el archivo ha cambiado desde que abriste los ajustes,
vuelve a abrirlos antes de guardar.

Como excepción, se permite `alt-g` si el único conflicto es el atajo global
antiguo de Better Changes: el atajo del layout tiene prioridad y el global
permanece intacto para otros layouts.

El atajo y el editor se guardan en archivos distintos: si falla la segunda
escritura después de guardar el atajo, el panel indica que el guardado fue parcial.

El campo admite combinaciones de `ctrl`, `alt`, `shift` y `cmd` con letras,
números, `f1`–`f12` o las teclas de navegación indicadas por Herdr. El layout
debe incluir el controlador de Changes Plus para que el atajo funcione.

## Licencias y procedencia

Basado en el mod [better-changes de munza/herdr-mods](https://github.com/munza/herdr-mods/tree/main/better-changes), bajo Apache 2.0: ver `LICENSE`. Esta versión modifica el comportamiento y la presentación del mod original.

`mods/changes-plus/syntax.js` procede de [Herdr Annotator](https://github.com/jakub-tucek/herdr-annotator), bajo licencia MIT: ver `LICENSE-ANNOTATOR-MIT`.
