# PRE-01-B4.3 · Orden de creación en bandejas

Base de trabajo: `codex/pre-01-b4`, cierre B4.1 `606393bb986c6e43a0d4ad4b0f200817a035d416`. El operador aprobó el orden predeterminado en Expedientes, Solicitudes de Intervención y Mesa de Control. PRE-01-B4.3 queda cerrada técnica y funcionalmente.

| Bandeja | Relevamiento | Orden predeterminado aplicado |
| --- | --- | --- |
| Expedientes | PostgreSQL ordenaba por secuencia ascendente. No hay paginación en esta vista. | `expedientes.creado` descendente y secuencia descendente como desempate. El backend entrega la lista ordenada. |
| Solicitudes de Intervención | El repositorio no tenía un orden explícito. La fecha de ingreso es editable y corresponde al trámite. El alta en pantalla agregaba el resultado al final. | `solicitudes_intervencion.creado` descendente, UUID descendente como desempate y altas sin fecha al final. El frontend vuelve a consultar el conjunto tras el alta y aplica sus filtros sin reordenarlo. |
| Mesa de Control, bandeja de trabajo | La opción inicial agrupaba por prioridad y usaba la antigüedad en días. Esta antigüedad usa la fecha administrativa para solicitudes. | Primero la prioridad existente, luego el instante de creación descendente y desempate por tipo e ID. La creación desconocida queda al final de su prioridad. Se ordena el conjunto filtrado antes de tomar el tramo de página. |
| Mesa de Control, alertas | Agrupaba por categoría y prioridad y usaba la antigüedad para el orden interior. | Conserva categoría y prioridad. Dentro de ambas aplica creación descendente con desempate por tipo e ID antes del límite de alertas. |
| Actividad reciente, historial y otras listas | Actividad reciente representa eventos, incluso de expedientes que dejaron de estar activos. Historiales, documentos y otras secuencias tienen su propia cronología. | Sin cambios. El relevamiento no identificó otra bandeja equivalente de altas de solicitudes o expedientes. Se excluyeron catálogos administrativos, cronologías y listas contextuales de actos y documentos. |

En Mesa de Control el selector existente muestra «Prioridad y creación reciente» como valor inicial. «Prioridad y antigüedad», «Más antiguos» y «Más recientes» se mantienen con su comportamiento manual previo, basado en el indicador de antigüedad, y conservan filtros, búsqueda y paginación. La opción inicial es la recomendada para ver altas recientes dentro de cada prioridad. El timestamp de expediente sin zona se interpreta como hora institucional argentina al compararlo con los instantes de solicitudes, que se guardan con zona horaria.

## Migración

`20261217_0036` agrega `solicitudes_intervencion.creado` con un valor predeterminado de PostgreSQL para las altas nuevas. Primero agrega la columna anulable y después instala su valor predeterminado. Así, los registros previos quedan sin fecha de creación cuando no existe un dato confiable. No se reconstruye el timestamp a partir de fecha administrativa, número o modificaciones. La edición conserva el valor original. DI-001 sigue aplicando a los datos sintéticos.

Se comprobó la instalación desde cero en `sigdst_fc03_upgrade_test` y la actualización del entorno visual `sigdst_b4_ux_test` de 0035 a 0036. En el entorno visual, las ocho solicitudes previas quedaron con el timestamp desconocido y las altas sintéticas nuevas recibieron un timestamp real.

## Verificación

- **76 pruebas frontend aprobadas**, typecheck, build y controles de diferencias satisfactorios. El build mantuvo los avisos previos de lucide-react.
- Ejecutor seguro de backend con integraciones PostgreSQL. **738 pruebas aprobadas**. Cobertura de altas, fechas administrativas invertidas, edición, empates, solicitudes sin fecha, prioridad y orden previo a paginar. El primer pase detectó un fixture que dependía de diferencias de reloj entre dos altas consecutivas de expedientes. Se fijaron dos horas distintas en ese fixture y el pase final resultó satisfactorio.
- La regresión de continuidad B4.2 también pasó en Chrome a las dos resoluciones.
- Chrome verifica las tres bandejas y el selector manual a 1920 × 1080 y 1366 × 768 al 100 %, con registros sintéticos de prefijo `B43-ORDEN-SINTETICO`. Entre las solicitudes normales, `SOL-B43-ORDEN-SINTETICO-01` fue creada después de `…-99`, aunque su ingreso administrativo figura en 2020 frente a 2024. Se verifica también la prioridad superior de `…-00`. En Expedientes, `033-B43-ORDEN-SINTETICO-01/2026` precede a `…-99/2026` por alta y no por número.
- La prueba `node frontend/tests/ordenB43.browser.cjs` usa `B42_FRONTEND`, `B42_API`, `B42_CUENTA` y `B43_CASOS` (JSON externo con prefijo y listas de números esperadas para solicitudes, expedientes y Mesa). `B43_CAPTURAS`, `B42_PLAYWRIGHT_MODULE` y `B42_BROWSER_PATH` son opcionales. Bloquea escrituras distintas del inicio de sesión.
- El entorno de revisión es `http://localhost:5173`, con el backend aislado en 8014. Las capturas de las tres bandejas se entregan fuera de Git.

N-01 permanece abierta. B4.4 se tramita en un cambio independiente.
