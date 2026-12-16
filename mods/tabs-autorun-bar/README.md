# Tabs Autorun Bar (prueba)

Copia personal de la barra nativa de Herdr para una prueba explícita: un clic
en una pestaña local nombrada exactamente `Opencode` envía `opencode` a su
única terminal si Herdr la identifica como shell. No actúa en otras pestañas,
con varios paneles, ni mientras la terminal aparece ocupada por otro programa.

**Riesgo aceptado:** una shell puede contener un borrador. `hc send` puede
esperar antes de entregar el texto; la comprobación no es atómica y la terminal
puede cambiar entretanto. El texto enviado podría ejecutar un borrador o llegar
a otro programa. No usar en terminales con trabajo pendiente.

Esta copia sustituye a la barra nativa en un layout personal y no recibe sus
actualizaciones automáticamente. El prototipo independiente `tabs-autorun`
no se modifica.
