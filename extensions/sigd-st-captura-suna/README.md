# SIGD-ST · Captura SUNA

Versión 1.0.3. Extensión independiente con validación funcional aprobada el 14/12/2026. Esta versión cierra SI-01-B.

En Chrome, abrí `chrome://extensions`, activá el modo desarrollador y elegí **Cargar descomprimida** con esta carpeta. Si las dos extensiones están instaladas, seleccioná **Captura SUNA**.

1. Abrí la solicitud de SUNA y esperá a que termine de cargar.
2. Pulsá **Capturar solicitud SUNA** desde esa pestaña. Con un solo clic se captura el área documental y se descarga automáticamente el PNG con el nombre `SUNA_[ID].png`, usando el ID de la solicitud abierta.
3. Encontrá el PNG en las descargas de Chrome. El icono muestra **OK** al completar la descarga o **!** si falla. Si ya existe un archivo con el mismo nombre, Chrome agrega un sufijo para conservarlo.

Chrome muestra su aviso de depuración mientras se solicita la captura. El recorte se mide en la ficha renderizada, desde el encabezado hasta el final de la tabla de comentarios, incluso si la tabla queda fuera de la ventana visible. La barra flotante de acciones se oculta durante la toma. Sus estilos y el desplazamiento se restauran al terminar, incluso si la toma falla. Cerrá los modales manualmente antes de pulsar el icono.

Los comentarios extensos quedan truncados en el PNG tal como SUNA los muestra en la ficha.

La futura integración deberá recuperar automáticamente el ID SUNA a partir del nombre del PNG, asociar el respaldo con la solicitud correspondiente y permitir buscarla por ese ID dentro de SIGD-ST.

Pruebas unitarias desde la raíz del repositorio con `node --test extensions/sigd-st-captura-suna/tests/*.test.mjs`. La prueba sintética de Chrome se ejecuta con `node extensions/sigd-st-captura-suna/tests/navegador.mjs` y utiliza Playwright. Las variables `SUNA_PLAYWRIGHT_MODULE` y `SUNA_BROWSER_PATH` permiten indicar las rutas locales.
