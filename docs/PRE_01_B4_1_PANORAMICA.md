# PRE-01-B4.1 · Aprovechamiento de pantalla

Implementación en `codex/pre-01-b4`, sobre el cierre de B4.2 `d5f53df929371bd6b9b078c0935da4d07293c60f`. Etapa cerrada técnica y visualmente tras la revisión del operador al 100 %, incluidos los ajustes finales. El operador confirmó las cuatro pantallas, el aprovechamiento del ancho del modal, la legibilidad de las columnas y la acción única de validación con su advertencia y bloqueo visibles.

| Pantalla | Distribución implementada | Verificación |
| --- | --- | --- |
| Editor de disposiciones | Campos administrativos en una grilla horizontal. Área de edición con crecimiento vertical y desplazamiento del cuerpo del modal. Las acciones se mantienen en un pie fijo dentro del diálogo. | Cuatro campos en una fila en ambas resoluciones. Texto extenso sin desplazamiento interno del campo en Chrome. Guardar visible tras recorrer el contenido. Los tres comprobantes se verificaron en la pestaña documental y en la vista previa de la disposición. |
| Liquidación de Pago y proveedor | Panel izquierdo para los datos económicos, panel derecho para el control administrativo. Un cuerpo desplazable para ambos. Los avisos y la invalidación mantienen sus controles. | Paneles simultáneos y razón social larga visible. Pestaña de comprobantes con tres filas reales del PDF sintético. |
| Detalle de expediente | Encabezado agrupado, cuatro indicadores en una fila, próxima acción destacada y datos administrativos junto a Completitud. Síntesis contractual y disposiciones conservan sus tablas. | Tres contrataciones visibles en la síntesis; el contexto, la próxima acción y Completitud aparecen sin recorrer toda la ficha. |
| Alta manual | Formulario de ancho completo, campos breves en una grilla, superficie completa para la tabla de contrataciones y pie con acción de creación. | Tres filas, selección y eliminación, razón social y objetos extensos, sin desbordamiento horizontal de tabla a las resoluciones objetivo. El ensayo no guardó un expediente. |

La implementación conserva los campos, controles y acciones de B4.2. El ajuste alcanza únicamente el frontend. No cambia las API, el esquema, las reglas de negocio, las validaciones, los permisos, los montos, la generación Word ni las disposiciones definitivas. Las referencias terminológicas residuales de proveedor, actividad reciente y Completitud siguen en B4.4. B4.3 y N-01 permanecen fuera del alcance.

## Evidencia y reproducción

Pruebas frontend: 76 aprobadas; typecheck, build y `git diff --check` satisfactorios. El build mantuvo los avisos de directivas de módulo de lucide-react. Las regresiones Chrome B4.2 y E5-B pasaron al 100 % en 1920 × 1080 y 1366 × 768. En B4.1 se capturaron las vistas implementadas en esas mismas resoluciones y se compararon con las capturas reales anteriores. Los archivos gráficos se entregan fuera de Git.

`frontend/tests/panoramicaB41.browser.cjs` utiliza un caso sintético con una liquidación analizada, control favorable, borrador existente, tres contrataciones y tres comprobantes. Ejecutar `node frontend/tests/panoramicaB41.browser.cjs` con `B42_FRONTEND` y `B42_API` locales, `B42_CUENTA` apuntando al JSON externo de autenticación de prueba, `B41_CASO` apuntando al JSON con número interno, número de liquidación, razón social y cantidad de comprobantes, y opcionalmente `B41_CAPTURAS`, `B42_PLAYWRIGHT_MODULE` y `B42_BROWSER_PATH`. El ensayo bloquea escrituras de negocio y descarta la edición de texto tras medir su altura.

Para la validación manual, ingresar en `http://localhost:5173` y buscar **033-PRUEBA-V04-8/2026**, Liquidación de Pago **2026-990088**. El expediente queda con borrador y sin disposición emitida. El alta manual se puede consultar desde **Expedientes → Nuevo Expediente Manual**. El entorno usa `sigdst_b4_ux_test`, conforme a DI-001.


## Ajustes finales tras revisión manual

- **Modal de Liquidación de Pago 2026-990088.** Los dos paneles ocupan el ancho útil. La grilla anterior podía reservar espacio para una tercera columna cuando el área de invalidación abarcaba toda la línea. Se fijaron dos columnas iguales para los anchos objetivo. En pantallas más estrechas se apilan.
- **Contrataciones de 555/2026.** Se repartió el espacio entre proveedor y objeto y se reservaron anchos según contenido para importes, CUIT, porcentajes y acciones. Los encabezados «Formalizado» y «Ejecución» se mantienen en una línea. Se verificaron tres contrataciones, el proveedor de nombre largo y una tabla sin desplazamiento horizontal.
- **Validación administrativa de 555/2026.** «Completar validación» y «Ir a validar o revalidar» llevaban al mismo bloque de la pestaña Validación. Se conserva la acción principal y el aviso de emisión bloqueada. Si la próxima acción tiene otro destino, incluido un bloque distinto de la misma pestaña, el aviso conserva su acceso propio.

Se mantienen la tipografía, los márgenes globales y la barra lateral. Chrome verificó los tres ajustes al 100 % en 1920 × 1080 y 1366 × 768. El escenario adicional se activa con `pendienteValidacion` en `B41_CASO`, indicando el número del expediente sintético pendiente que contiene tres contratos y usa el proveedor largo del caso base. La comprobación hace consultas y navega al bloque de validación sin registrar actuaciones. Las capturas finales se entregan fuera de Git.


## Observación residual de navegación lateral

Se ancló la navegación de escritorio al viewport y se habilitó su desplazamiento interno en alturas reducidas. El operador confirmó la visibilidad de los elementos de navegación al llegar al final del Historial de 033-PRUEBA-V04-8/2026. Las comprobaciones y la conformidad visual se registran en el [informe de consolidación](PRE_01_B4_CIERRE.md#observación-residual-b41--navegación-lateral).
