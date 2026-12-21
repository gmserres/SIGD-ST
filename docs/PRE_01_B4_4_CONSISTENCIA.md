# PRE-01-B4.4 · Consistencia terminológica y visual

Base `codex/pre-01-b4`, cierre de B4.3 en `6b368ae94b385cc4a37772102da250f7599640d9`. B4.4 quedó cerrada técnica y funcionalmente con la conformidad manual del operador.

| Superficie | Ajuste |
| --- | --- |
| Control administrativo del proveedor | El estado accionable se presenta como «Control pendiente» y el comando como «Controlar proveedor». Se conserva el motivo de la habilitación o del bloqueo. Si el botón ya ofrece el control, se omite la instrucción equivalente. Los dos avisos históricos conocidos sobre razón social se presentan con el término vigente, sin modificar registros. |
| Liquidación y actuaciones pendientes | Los mensajes de incorporación, análisis, identificación, contratación, proveedor y habilitación de la disposición identifican el documento distrital como Liquidación de Pago. La interfaz conserva las diferencias entre análisis, control del proveedor y gestión de la disposición. |
| Completitud y finalización | Se elimina el encabezado redundante y se consolida el mensaje de inconsistencia económica. «Cerrar expediente» abre el formulario y desaparece mientras se confirma. «Confirmar cierre», «Confirmar desistimiento» y «Confirmar archivo» distinguen las operaciones. Se mantienen la fecha, la confirmación y el motivo según corresponda. |
| Actividad reciente e historial | Las acciones conocidas tienen títulos legibles según su código, incluidas incorporación, análisis, regularización, invalidación y control. Se conserva la cronología y el detalle original de las actuaciones. |
| Disposiciones y documentos | Se distingue la gestión del borrador de la consulta de una disposición emitida. Se mantienen los indicadores de formalización, cierre y archivo, el diseño Word y la nomenclatura de datos propuestos y definitivos ya aprobada. |

Los cambios afectan texto de presentación y agrupación de avisos, no campos, endpoints, códigos, permisos, cálculos ni validaciones. El discriminador técnico `OP` conserva su función interna. Se preservan las referencias a la Orden de Pago ministerial, el extractor y los PDF originales. Los detalles históricos que conservan texto de auditoría original y las referencias documentales conservan su trazabilidad. No hay cambios en el modelo ni nuevas migraciones. Se conserva la distribución y tipografía de B4.1. La paginación de catálogos y la reorganización general de Administración permanecen registradas como mejoras de otras pantallas, fuera de esta intervención.

## Verificación

- Ejecutor seguro con PostgreSQL aislado y migración vigente `20261217_0036`. **738 pruebas backend** aprobadas, con aserciones de mensajes actualizadas donde correspondía. Se conservaron las regresiones de extracción y numeración ministerial y de integridad Word.
- **76 pruebas frontend**, typecheck, build y controles Git aprobados. El build conserva los avisos previos de lucide-react.
- Regresiones Chrome B4.1, B4.2 y B4.3 aprobadas a **1920 × 1080** y **1366 × 768**, al 100 %.
- `frontend/tests/consistenciaB44.browser.cjs` verifica ambas resoluciones, la actividad por código, un único control accionable, la advertencia histórica con el rótulo actualizado y la confirmación de cierre. El script bloquea escrituras administrativas. Usa `B42_FRONTEND`, `B42_API` y `B42_CUENTA` locales, y `B44_CASOS` con las referencias sintéticas `pendiente`, `historico` y `cierre`. Se puede indicar `B44_CAPTURAS`, `B42_PLAYWRIGHT_MODULE` y `B42_BROWSER_PATH`.

## Casos para revisión

| Expediente | Acceso sugerido |
| --- | --- |
| 033-PRUEBA-V04-9/2026 · Liquidación de Pago 2026-990089 | Mesa de Control → Alertas → expediente. Control administrativo pendiente. El caso queda con el botón operativo disponible y sin ejecutar el control. La incorporación aparece en Actividad reciente. |
| 033-PRUEBA-V04-8/2026 · Liquidación de Pago 2026-990088 | Expedientes → Documentos → detalle de la liquidación → Control económico y contractual. El aviso almacenado por diferencia de razón social conserva su sentido y se muestra con el nombre actual del documento. |
| 033-PRUEBA-V04-3/2026 | Expedientes → Resumen → Completitud → Cerrar expediente. Verificar el rótulo de confirmación y el bloqueo de actuaciones. El operador abrió y revisó la confirmación, sin ejecutar el cierre. |
| 033-PRUEBA-V04-1/2026 | Expediente ya archivado. Consultar Historial y el acto existente para comprobar la distinción de estados y acceso posterior. |

Entorno aislado `http://localhost:5173`, base `sigdst_b4_ux_test`. Las capturas quedan fuera de Git. Se mantiene DI-001 y N-01 abierta. La consolidación local se registra en el informe de cierre integral.


## Aceptación manual

El operador aprobó el control administrativo pendiente, el caso habilitado con advertencia por diferencia de razón social, el resumen y la completitud, y la terminología «Liquidación de Pago». En B4.4-V03 verificó un único comando de cierre, el aviso de bloqueo de nuevas actuaciones, la fecha y la conformidad expresa. «Confirmar cierre» se mantuvo deshabilitado mientras la casilla estaba sin marcar. La revisión se detuvo antes de confirmar el cierre. Esta comprobación completa los cuatro bloques UX y no constituye autorización de uso institucional.
