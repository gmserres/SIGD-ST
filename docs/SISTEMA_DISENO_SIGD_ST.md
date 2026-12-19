# Sistema de diseño SIGD-ST v1.0

**Versión 1.0 aprobada en la revisión visual autenticada de E3.** Es la referencia de interfaz para Expediente Inteligente y la base reutilizable de Fondo Compensador. E3.1 definió los componentes compartidos y E3.2 a E3.3-E los aplicaron a Resumen, Contrataciones, Documentos, Validación, Disposiciones e Historial.

## Diagnóstico de partida

- La aplicación ya tiene identidad institucional, logotipos y navegación lateral azul. La tipografía de interfaz usa Segoe UI con Arial como alternativa.
- `frontend/src/styles.css` concentra estilos globales y variantes por pantalla. Ya existen avisos, botones, tarjetas, formularios y contenedores de tabla. Los diálogos y las pestañas aparecen en distintas pantallas con convenciones locales.
- Expedientes y Fondo Compensador ya cuentan con tarjetas de control contractual, control por OP y completitud del trámite. Esos componentes siguen siendo responsables de los datos y sus acciones. La biblioteca visual recibe valores y estados de sus consumidores.
- React, TypeScript y Vite cubren la implementación. Se mantiene lucide-react para los iconos existentes y se usa el ejecutor de pruebas de Node del proyecto.

## Identidad y distribución

- Conservar los logotipos, la barra lateral y la paleta azul institucional. Los tokens `--sigd-*` de `frontend/src/design-system.css` definen tipografía, colores, estados, espaciado, radios y dimensiones. La unidad de espaciado es 4 px, con pasos habituales de 8, 12 y 16 px.
- Diseñar primero a 1920 × 1080 y revisar también a 1366 × 768, ambos al 100 %. Distribuir encabezado, indicadores y acciones en horizontal cuando haya espacio. Permitir que las filas se reorganicen. Usar columnas con mínimo flexible y permitir el salto de línea en textos largos.
- Mantener visible la identificación, el estado, los indicadores decisivos y los bloqueos con su próxima acción. Ubicar datos secundarios en pestañas, detalles desplegables o modales. Mantener la estructura en expedientes activos, cerrados y archivados. El estado y los permisos determinan las acciones disponibles.
- Confinar el desplazamiento horizontal a la región de una tabla cuando lo requieran sus datos. Mantener los importes alineados a la derecha y con dígitos tabulares. El encabezado y las acciones deben poder reorganizarse con identificadores, objetos y mensajes largos.
- Comunicar estados con texto visible. Usar foco visible, controles nativos y nombres accesibles. Mantener la casilla junto a la primera línea de su descripción. Etiquetar los campos y asociar sus mensajes de ayuda y error.

## Componentes

Importar desde `frontend/src/components/ui`. Mantener los valores persistidos y las decisiones funcionales en los componentes de dominio.

| Componente | Uso |
| --- | --- |
| `SectionHeader` | Título, contexto y acciones disponibles. Ubicarlo debajo del título principal de la pantalla. |
| `EconomicIndicators` | Pares de etiqueta e importe ya formateado. Usar identificadores estables y distinguir montos ausentes de saldos cero. |
| `Stages` | Secuencia ordenada con etapa actual y estado textual. |
| `Tabs` | Selección controlada con identificadores estables, paneles que preservan su contenido y navegación con flechas, Inicio y Fin. Usar paneles con contenido disponible para que la activación por teclado sea inmediata. Usar `panelTabIndex={-1}` si el panel comienza con un control enfocable. |
| `CompactTable` | Tabla semántica con título y región enfocada para desplazamiento. Definir encabezados con alcance y usar `ds-amount` en celdas monetarias. |
| `Notice` | Aviso informativo, éxito, advertencia o bloqueo. Para un bloqueo, describir la causa y la próxima acción fuera del contenido de pestañas. |
| `Button` | Variantes primaria, secundaria, neutra y crítica, con estado deshabilitado nativo. Usar `type="submit"` explícito para enviar formularios. |
| `Modal` | Diálogo nativo, con nombre accesible a partir del título. Proveer acción visible para cerrar o cancelar y gestionar el cierre desde el consumidor. |
| `Field` y `Checkbox` | Campos asociados a etiqueta, ayuda y error. Casilla nativa con descripción contigua y clic en la etiqueta. |

El aviso, el botón, el diálogo y la casilla reutilizan las clases visuales existentes. En E3.1, la tarjeta de completitud ya usa la casilla compartida en las confirmaciones de cierre y reapertura.

## Formatos argentinos

- Importes en ARS con punto de miles y coma decimal. Usar `formatearMonedaARS` o `formatearCentavosARS` de `utils/moneda.mjs`.
- Fecha administrativa en `DD/MM/AAAA`. Si existe hora registrada, presentarla en la zona de Buenos Aires con `formatearFechaHoraArgentina` de `utils/fechas.ts`. Conservar la distinción entre fecha administrativa y fecha de registro.
- CUIT en `XX-XXXXXXXX-X` con `formatearCUIT` de `utils/cuit.ts`. La función se usa para presentación y conserva valores históricos no canónicos para que puedan revisarse.

## Verificación de adopción

En cada pantalla que adopte la biblioteca, revisar ambas resoluciones con textos y tablas largos, estados activo, cerrado y archivado, bloqueos visibles y navegación con teclado. Comprobar la apertura del modal, Escape, retorno del foco y preservación del contexto al cambiar de pestaña. Las pruebas de E3.1 cubren el marcado y los formatos de los componentes.

## Aplicación en Expedientes, etapa E3.3-A

- Destacar los cuatro importes del encabezado. La ejecución y las etapas comparten una franja. Las etapas completas usan icono y texto, y las pestañas con colecciones anuncian su contador. En expedientes archivados, la acción principal abre Historial.
- En Resumen, agrupar los datos administrativos en columnas y mostrar en paralelo la síntesis contractual y las disposiciones cuando hay espacio. El objeto de la contratación abre su detalle y el número de disposición conduce a su bloque. Las fechas de cierre y archivo se muestran cuando están registradas.
- En Contrataciones, mantener una fila por contrato. La búsqueda combina proveedor, CUIT u objeto con el filtro de estado. El porcentaje de ejecución es independiente del estado contractual. El detalle usa un diálogo amplio con General, Órdenes de Pago y Modificaciones. Las operaciones existentes se muestran según el estado y el rol. La consulta sigue disponible en expedientes terminales.

### Verificación de E3.3-A

- Typecheck, build y `git diff --check` aprobados. Las 46 pruebas frontend pasaron, incluidas tres nuevas sobre contadores y etapas accesibles, filtros y permisos de gestión contractual.
- Navegador con datos ficticios y API simulada. A 1920 × 1080 y 1366 × 768 al 100 %, Resumen tuvo dos tablas en paralelo, las pestañas quedaron visibles y el ancho del documento coincidió con el ancho útil de la ventana. Se comprobó el acceso desde ambas tablas del Resumen, la búsqueda y el filtro, la OP vinculada, el historial del modal, la navegación con flechas y Fin, el foco inicial y su retorno al cerrar con Escape y con el botón.
- Se comprobó el modo de consulta en un expediente ficticio archivado y la disponibilidad del alta y del formulario de modificación en uno activo. La comprobación visual autenticada con A–D y la ejecución de operaciones contra el backend quedan fuera de estas verificaciones. La sesión simulada no envió escrituras.

## Documentos y Órdenes de Pago, etapa E3.3-B1

- Una fila por documento y filtros por número o nombre, tipo y estado. Las OP invalidadas conservan el bruto original para consulta, con una marca explícita de exclusión. La disposición asociada se identifica en la tabla y se abre desde el detalle de la OP.
- El detalle usa un modal con General, Control económico y contractual, y Comprobantes y retenciones. Los avisos generales de la OP quedan visibles antes de las pestañas. La identificación, la vinculación, el control de proveedor y la invalidación conservan las operaciones vigentes. Los acumulados y saldos contractuales se rotulan como actuales.
- La incorporación usa dos modales compactos. La única contratación vigente se muestra preseleccionada. Si hay varias, la selección inicial queda vacía. La vista previa y la descarga siguen usando el servicio autenticado.
- Se verificaron con API simulada el ancho de la página y la estabilidad del fondo a 1920 × 1080 y 1366 × 768 al 100 %, los filtros, los datos de invalidación, los comprobantes y retenciones, la navegación por teclado, Escape, el retorno del foco y la conservación del formulario de identificación al cerrar y cambiar de pestaña. Se comprobaron ambos casos de selección contractual y la ausencia de incorporación en un expediente archivado.
- Typecheck, build y `git diff --check` aprobados. Las 50 pruebas frontend pasaron, incluidas cuatro nuevas. Queda pendiente la comprobación autenticada sobre A–D. La simulación no ejecutó cargas ni invalidaciones en el backend.

## Consolidación visual E3.3-B2

### Jerarquía de botones

| Variante | Apariencia y uso |
| --- | --- |
| `primary` | Fondo azul institucional y texto blanco. Reservar para la acción principal del contexto, como guardar o incorporar. |
| `secondary` | Fondo claro con borde y texto azules. Usar para consultar, navegar o ejecutar una acción alternativa. |
| `neutral` | Fondo gris. Usar para cerrar o cancelar. |
| `critical` | Fondo rojo y texto blanco. Usar para invalidar o anular, incluidas sus confirmaciones. |
| `disabled` | Atributo nativo que aplica fondo, borde y texto grises atenuados sobre cualquier variante. |

`UserMenu` integra identificación y salida en el extremo derecho del encabezado. El disparador muestra icono, nombre abreviado y chevron. El panel muestra nombre completo, rol y acción de cierre de sesión. Se abre con Enter o Espacio, conserva el recorrido natural con Tab y vuelve al disparador al cerrar con Escape.

### Consulta histórica

- Usar «No registrado» para un valor ausente en una consulta histórica, «Pendiente de análisis» cuando el análisis todavía corresponde y «No aplica» cuando el campo es ajeno al documento. El nombre del archivo identifica el original y se conserva separado del número administrativo.
- Mostrar una única advertencia de exclusión económica en el detalle de una OP invalidada. Mantener el original, el motivo, la fecha, el responsable y el vínculo contractual. Usar hechos de consulta, con los controles operativos fuera de ese detalle histórico.
- Mostrar las fechas de cierre y archivo en Resumen. El bloque de archivo conserva la procedencia y el registrante. En una contratación, mostrar el nombre del responsable si coincide con el actor del alta estructurada o con el identificador del usuario de sesión. Si falta una correspondencia, presentar el identificador registrado.
- Reservar el espacio de la barra de desplazamiento en Expediente Inteligente y mantener estable el fondo mientras un diálogo nativo está abierto.

### Verificación de E3.3-B2

La revisión de navegador usó datos y API simulados, a 1920 × 1080 y 1366 × 768 al 100 %. Se verificaron el encabezado, Escape y el retorno del foco, el cierre de sesión simulado, el fondo estable, una sola advertencia para la OP invalidada, el vínculo y la ausencia de instrucciones operativas. Se comprobó la selección contractual única y múltiple, la conservación del archivo elegido, el tipo de documento complementario y el estado deshabilitado. No se enviaron incorporaciones ni se modificaron expedientes.

## Validación administrativa, etapa E3.3-C

- Organizar los controles informados por el backend en dos columnas, con identificación y datos del expediente a la izquierda y controles documentales y fiscales a la derecha. Mostrar el resultado y la observación de cada pendiente o bloqueo. Calcular el progreso con los controles aplicables de esa consulta. La preparación administrativa conserva su propio bloque y queda desplegada si tiene requisitos pendientes.
- Distinguir controles pendientes, checklist completo sin validación registrada, validación vigente y revalidación requerida. La vigencia proviene de la consulta administrativa y la necesidad de revalidar, del estado informado por el expediente. La fecha, hora y el responsable se muestran si están registrados. El motivo de invalidación se toma de la actuación histórica correspondiente cuando existe.
- Mantener el guardado del checklist físico y la validación separada según las operaciones y requisitos vigentes. En el checklist físico, usar la casilla compartida con etiqueta clickeable junto a cada descripción. Los expedientes cerrados y archivados admiten consultas de los controles y del registro histórico, con las acciones de edición ocultas.
- Se comprobaron los cuatro estados y la consulta archivada con datos simulados. A 1920 × 1080 y 1366 × 768 al 100 %, la lista conservó dos columnas y no generó desplazamiento horizontal. Se verificaron el clic en la etiqueta, Espacio, Escape y el retorno del foco. La simulación no ejecutó guardados ni validaciones reales.

## Disposiciones, etapa E3.3-D

- Usar una tabla compacta con búsqueda por disposición, OP o proveedor y filtros por estado y bloqueo. Una OP válida sin acto se muestra como pendiente en su propio contador. El indicador de la pestaña conserva el recuento de disposiciones emitidas y formalizadas.
- Usar un modal amplio con General, Texto de la disposición y Formalización. Mantener el acceso a la Orden de Pago y al Word autorizado. El texto extenso se desplaza internamente y el editor conserva sus acciones visibles al desplazarse.
- Conservar las operaciones existentes de generación, regeneración, guardado, emisión y formalización. La edición conserva sus cambios locales al cerrar el modal o consultar la OP y regresar dentro del mismo expediente. La emisión se bloquea si el texto visible tiene cambios pendientes, el borrador está obsoleto o no se confirma la vigencia administrativa. La confirmación de cada operación depende de su respuesta del backend.
- En expedientes cerrados o archivados, presentar los actos y borradores disponibles en modo de consulta, sin filas de trabajo pendiente. Mostrar como ausentes los datos históricos que el acto no registre. El borrador guardado sigue dependiendo del mecanismo existente del backend, que lo conserva en memoria de proceso.
- La verificación de navegador con API simulada cubrió OP sin acto, borrador, emitida, formalizada, bloqueo de proveedor, revalidación y consulta archivada. A 1920 × 1080 y 1366 × 768 al 100 % se comprobaron el desplazamiento interno, el ancho de la página, Escape y la restitución del foco. Se verificó la conservación del texto y del número sin guardar al ir a la OP y volver. La simulación no realizó escrituras reales.

### Ajustes E3.3-D2

- En expedientes archivados, mantener «Modo consulta» como indicación y usar la pestaña Historial con su contador para acceder a las actuaciones. En expedientes activos, mantener el acceso a la próxima acción. Presentar los fondos mediante sus etiquetas compartidas, como «Fondo Compensador».
- Mostrar el texto con párrafos, saltos, negritas y tablas cuando el original esté estructurado en Markdown. Renderizar los elementos mediante React y presentar el HTML ingresado como texto. Mantener el Markdown original al editar el borrador.
- Mantener el título, las acciones superiores y las pestañas visibles mientras se desplaza el panel de contenido. Acotar el desplazamiento horizontal de tablas anchas a su propia región. Al regresar de un documento relacionado, recuperar la pestaña de origen y devolver el foco al control que abrió el documento.
- **Requisito previo a producción.** Persistir los borradores guardados de disposiciones de forma que puedan recuperarse después de reiniciar el backend. Esta etapa ajusta su presentación y conserva el mecanismo de guardado existente.
- **E4-A aprobada.** El Word institucional de Fondo Compensador se rige por las pautas de presentación del apartado E4-A.
- **E4-B validada.** La vista previa presenta la proyección del Word institucional, incluidas las tablas y el detalle económico sin encabezados inventados. La consulta de una disposición emitida permite descargar su Word con el nombre administrativo, también desde expedientes archivados. Si la descarga falla, el mensaje se muestra junto a la acción y el texto de la disposición sigue disponible.
- **E5-A y E5-B.** El borrador de la OP se recupera al abrir la disposición. «Guardar borrador» se habilita al cambiar el texto o el número propuesto. Tras la confirmación del servidor se informa el guardado y se muestra la última modificación con fecha, hora y responsable.
- **Edición y concurrencia.** La salida del editor ofrece guardar, descartar o cancelar. Regenerar requiere confirmación si sustituye ediciones manuales. Ante un conflicto se conservan los cambios locales y se permite consultar la versión remota. Un borrador desactualizado bloquea la emisión hasta revisarlo.
- **E5-C y E5-D.** La validación autenticada aprobó el flujo, incluida la recuperación después de reiniciar el backend. La confirmación de formalización se muestra en el momento de la operación y desaparece al cerrar el modal o entrar en consulta de solo lectura. El estado «Formalizada» continúa visible en la consulta posterior.

### E4-A · Documento Word institucional de Fondo Compensador

- Aplicar el membrete, las imágenes, los márgenes, la tipografía y el interlineado del maestro aprobado mediante `storage/templates/disposicion_fc_presentacion.docx`. Reservar ese archivo para estilos y recursos de presentación. Los datos del acto, proveedor y pago se incorporan al generar cada documento.
- Mantener el cuerpo justificado y la identificación de los cinco artículos en negrita, con igual alineación y sin sangría de primera línea. Aplicar 12 pt posteriores a lugar y fecha, 6 pt posteriores a los párrafos del CONSIDERANDO y 8 pt entre artículos. La tabla del artículo 2° forma parte de ese artículo.
- Aplicar 12 pt exteriores a «CONSIDERANDO:», «EL CUERPO DE CONSEJEROS ESCOLARES DEL DISTRITO DE GENERAL ALVARADO / DISPONE» y «DISPOSICIÓN N° / EXPEDIENTE». Mantener juntas las líneas de cada bloque mediante propiedades de párrafo, sin separación interior ni líneas vacías para simular espaciado.
- Usar tablas nativas. En comprobantes, alinear los importes a la derecha, repetir la cabecera si la tabla continúa y mostrar siempre TOTAL en negrita con línea superior fina. En el artículo 2°, usar una tabla sin bordes visibles con el neto en negrita de 14 pt.
- Permitir que el contenido determine el número de páginas. La revisión en Word confirmó dos páginas para cada uno de los cuatro modelos aprobados, con el artículo 2° y su tabla en la misma página y la identificación final agrupada.

## Historial del expediente, etapa E3.3-E

- Usar una tabla compacta con fecha y hora, actuación, referencia relacionada, responsable y control de detalle. La pestaña conserva el total de actuaciones y la tabla informa cuántas coinciden con los filtros.
- Comenzar por las actuaciones recientes. Permitir invertir el orden desde la cabecera de fecha, conservando el orden de la API para eventos con el mismo instante. Mantener al final de su día las actuaciones cuya hora se desconoce y mostrar la fecha sin asignarles una hora.
- Combinar la búsqueda por texto y referencias con filtros por tipo y período inclusivo según la fecha argentina visible. Limpiar filtros recupera el total de actuaciones y conserva el orden elegido. Los filtros y el orden son operaciones de presentación.
- Desplegar el detalle en la propia tabla con un botón accesible. Mostrar los datos registrados en formatos argentinos y reservar las referencias técnicas para una sección secundaria. Usar el número administrativo como identificación principal y mantener una fila por cada actuación devuelta.
- Abrir OP, disposiciones y contrataciones mediante sus vistas existentes. Al cerrarlas, recuperar los filtros, el orden, el detalle abierto, la posición de lectura y el foco del Historial. Aplicar los permisos y el modo de consulta de las vistas de destino.
- Reutilizar `HistorialActuaciones` con un adaptador de referencias para futuros historiales. La pantalla de Solicitudes conserva su presentación actual.
- Se comprobó en navegador con 85 actuaciones simuladas a 1920 × 1080 y 1366 × 768 al 100 %. La prueba cubrió filtros combinados, inversión del orden, ausencia de hora, detalles, navegación contextual y recuperación del foco y la posición.
- La revisión autenticada aprobó los seis apartados del Expediente Inteligente. En E3.3-E se verificaron 85 actuaciones reales, el detalle desplegable, la consulta de una disposición y el retorno al contexto original. La combinación de filtros devolvió 1 de 85 actuaciones.
