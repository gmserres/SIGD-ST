# PRE-01-B4.2 · Continuidad operativa

Implementación sobre `codex/pre-01-b4`, base aprobada `894f1922978c030eb845e01ecb588c5b8a481643`. Etapa cerrada técnica y funcionalmente con aprobación del operador. Secuencia aprobada: B4.2 → B4.1 → B4.3 → B4.4.

La navegación usa el código y la identidad documental resueltos por el backend. Después de un análisis registrado, una validación exitosa o un control favorable, se consulta la próxima acción del expediente. Si corresponde otra liquidación, se navega por su identificador. Si el control devuelve una discrepancia o un error, el operador permanece en el detalle para ver el resultado. Los accesos de consulta y los accesos de acción tienen destinos diferenciados.

## Matriz de transiciones

| Acción | Destino previo | Destino B4.2 | Resultado y control |
| --- | --- | --- | --- |
| Acción contextual de Mesa, Expedientes o Próxima acción | Mesa y Próxima acción utilizaban destinos parciales. Expedientes mostraba la etiqueta junto a la apertura ordinaria. | El acceso contextual abre el documento, la disposición o la sección resuelta. «Abrir» en Expedientes mantiene Resumen. | El botón de la bandeja realiza una consulta de la próxima acción. |
| Incorporar Liquidación de Pago | Cierre del formulario, con aviso y sin abrir el registro. | Abre el documento devuelto por la carga en Control económico y contractual. | El aviso de revalidación se conserva. Una respuesta sin ID no abre otro documento. |
| Analizar o validar | El operador debía localizar manualmente el siguiente control. | Consulta próxima acción en el servidor tras el éxito. Si permanece en el mismo documento se enfoca el control aplicable. | Se conserva el error en la operación que falló. |
| Controlar proveedor | El resultado quedaba en la misma sección, sin continuidad. | Un control favorable lleva al destino actual del expediente, incluso al objeto de otra liquidación. | Si hay discrepancia o error, permanece en el control. |
| Generar o guardar borrador | El editor ya mantenía la revisión y el guardado en el mismo modal. | Preparar Disposición abre Texto. Generar y guardar mantienen la revisión o edición activa. | Se preservan las advertencias de cambios pendientes, el guardado durable y el conflicto de versión. |
| Consultar un borrador | General podía mostrar campos del acto como ausentes aunque existiera una propuesta. | General distingue número, ejercicio y fecha propuestos y muestra la imputación del borrador. | La consulta del acto emitido se basa en los datos definitivos. |
| Emitir | La confirmación quedaba en la sección de texto. | Permanece en la disposición emitida y abre Formalización. | Acto y Word quedan disponibles. Registrar y confirmar formalización siguen siendo pasos explícitos. |
| Formalizar | El acceso contextual abría General. Después de registrar, se veía la confirmación en el modal. | El acceso contextual abre Formalización. Tras registrar, el botón «Ir a la próxima acción disponible» consulta el estado vigente. | La consulta ordinaria abre General. Se conserva el aviso inmediato. |
| Cerrar | La acción del encabezado duplicaba el rótulo del comando en Completitud. | El encabezado ofrece navegación a cierre y archivo. Completitud conserva el comando único y su confirmación. | Tras cerrar, se conserva el expediente y se enfoca la sección de finalización. La habilitación de archivo sigue siendo del backend. |
| Archivar | La finalización actualizaba el estado sin llevar a la consulta histórica. | Completitud concentra la operación. Tras confirmar, se abre Historial. | El acceso histórico al acto y a su Word sigue disponible. |

Se mantiene el estado de los paneles visitados, los filtros de la lista de disposiciones y el retorno al expediente y pestaña de origen. La consulta relacionada vuelve al objeto de origen. Los cambios pendientes del editor siguen protegidos por la guardia existente.

## Archivos

- `frontend/src/main.tsx` y `frontend/src/utils/navegacionExpediente.ts` centralizan destinos, acceso contextual, retorno y consulta vigente.
- `frontend/src/components/disposiciones/ModalDisposicion.tsx` y `DisposicionOPCard.tsx` diferencian pestañas de entrada, datos propuestos y definitivos y continuidad tras emitir o formalizar.
- `frontend/src/components/expedientes/DocumentosExpediente.tsx`, `ControlEconomicoOPCard.tsx` y `CompletitudExpedienteCard.tsx`, junto con `frontend/src/components/proveedores/ControlProveedorOPCard.tsx`, conectan los resultados de análisis, control y finalización con la navegación del expediente.
- `frontend/tests/designSystem.test.mjs`, `disposicionE5B.browser.cjs` y `continuidadB42.browser.cjs` cubren destinos, guardado, errores y lectura del acto archivado.

## Verificación

Resultado: 76 pruebas frontend aprobadas, regresiones Chrome B4.2 y E5-B aprobadas en ambas resoluciones, typecheck, build y control de diferencias aprobados. El compilador mantuvo los avisos previos de directivas de módulo de lucide-react.

La prueba `frontend/tests/continuidadB42.browser.cjs` usa dos resoluciones al 100 %. Requiere `B42_FRONTEND`, `B42_API` (ambos locales), `B42_CASOS` (JSON con número interno, ID de expediente y documento para borrador, emitida, cierre, para_archivar y archivo) y `B42_CUENTA` (JSON externo con email y contraseña de Secretaría Técnica de prueba). `B42_CAPTURAS`, `B42_PLAYWRIGHT_MODULE` y `B42_BROWSER_PATH` son opcionales. Ejecutar con `node frontend/tests/continuidadB42.browser.cjs`. Usar escenarios sintéticos descartables en una instalación aislada. B22-CONS-03 contiene un ejemplo de preparación de expediente de FC por API. El caso de dos liquidaciones usa respuestas simuladas sobre la interfaz real para comprobar selección por identidad y rechazo del primer control. La prueba bloquea escrituras de negocio que no sean simuladas. La descarga archivada se coteja byte a byte contra la respuesta original del backend.

Para disponer de comparativas visuales se usan las capturas de B4-A y las capturas B4.2, almacenadas fuera de Git. Las dimensiones de referencia son 1920 × 1080 y 1366 × 768. La aceptación manual se registra a continuación.

## Validación manual y cierre

| Caso sintético | Evidencia aprobada por el operador |
| --- | --- |
| 033-PRUEBA-V04-1/2026 · Disposición 990081/2026 | Acceso contextual desde Mesa de Control, entrada en Texto, edición y guardado con contexto, emisión y apertura en Formalización, formalización y continuidad al cierre, comando principal único, archivo, consulta histórica y actualización de Mesa de Control. |
| 033-PRUEBA-V04-7/2026 · Liquidación de Pago 2026-990087 | Acceso directo al control administrativo del proveedor. Tras registrar un control favorable, apertura automática en Texto de la disposición, con «Generar borrador de Disposición» disponible. |

La evidencia del operador complementa la regresión automatizada. Se cierra PRE-01-B4.2 y se conserva el alcance de las reglas de negocio y los controles administrativos. DI-001 aplica a los datos sintéticos. La propuesta visual B4.1 requiere aprobación antes de implementar.

## Pendientes confirmados

- **B4.1** incorpora expresamente el alta manual de expedientes, con formulario panorámico y tabla de contrataciones, además de encabezado compacto, análisis panorámico y editor panorámico de disposiciones.
- **B4.3** requiere orden descendente por fecha real de creación y desempate estable en las bandejas acordadas. Debe preservar los órdenes de prioridad y cronología que ya correspondan.
- **B4.4** conserva los pendientes de consistencia y Administración y la revisión de los usos residuales de «OP» y «Órdenes de Pago» en el control de proveedor, la actividad reciente y la completitud del expediente.
- **N-01** sigue abierta e independiente. Se mantiene DI-001 y la separación de entornos. No hay cambios de esquema, API, reglas de negocio, plantillas ni documentos definitivos.

### Comparativas

| Pantalla | 1920 × 1080 | 1366 × 768 |
| --- | --- | --- |
| Acceso contextual a Formalización | Antes: `09a-destino-contextual-1920x1080.png` · Después: `formalizacion-contextual-1920x1080.png` | Antes: `09a-destino-contextual-1366x768.png` · Después: `formalizacion-contextual-1366x768.png` |
| Borrador | Antes: `08-borrador-1920x1080.png` · Después: `borrador-contextual-1920x1080.png` | Antes: `08-borrador-1366x768.png` · Después: `borrador-contextual-1366x768.png` |
| Confirmación de cierre | Antes: `10a-cierre-1920x1080.png` · Después: `confirmacion-cierre-1920x1080.png` | Antes: `10a-cierre-1366x768.png` · Después: `confirmacion-cierre-1366x768.png` |
| Confirmación de archivo | Antes: `10c-confirmacion-archivo-1920x1080.png` · Después: `confirmacion-archivo-1920x1080.png` | Antes: `10c-confirmacion-archivo-1366x768.png` · Después: `confirmacion-archivo-1366x768.png` |
| Siguiente liquidación tras control favorable | Después: `siguiente-liquidacion-1920x1080.png` | Después: `siguiente-liquidacion-1366x768.png` |

La captura anterior del borrador muestra el modo Edición y la posterior muestra la entrada funcional a la pestaña Texto. La distribución panorámica se evaluará en B4.1.

Las capturas de cierre y archivo muestran los formularios previos a la confirmación. La regresión de Chrome verifica el acceso, el comando único y que la navegación no emita escrituras administrativas, junto con la descarga del estado archivado ya preparado. El operador confirmó posteriormente el cierre y el archivo en el recorrido documentado.
