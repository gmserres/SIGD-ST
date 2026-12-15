# MC-01 · Mesa de Control General

## Arquitectura

La Mesa existente consulta `GET /mesa-control`. Es una proyección autenticada de solicitudes, decisiones, expedientes de Fondo Compensador, OP, disposiciones e historial persistido. Comparte el control de lectura de solicitudes y expedientes. Actualmente, los roles autenticados pueden consultar esos registros. Si se incorpora visibilidad por trámite, la misma política deberá aplicarse a todas las fuentes de la proyección antes de calcular indicadores, alertas o actividad.

El servicio de próxima acción determina la instrucción y el destino. La Mesa navega a las pantallas vigentes, conserva filtros, página, orden y posición de lectura al volver, y se recarga al recibir la notificación de una operación administrativa exitosa. La proyección no requiere migración. Las demás áreas institucionales se incorporarán cuando sus circuitos y permisos estén implementados.

## Indicadores

| Indicador | Inclusión | Exclusión |
| --- | --- | --- |
| Solicitudes pendientes de decisión | Solicitud sin decisión administrativa registrada. | Cualquier solicitud con decisión persistida, incluido un pedido de información adicional. |
| Expedientes activos | Expediente de Fondo Compensador con trabajo operativo según su estado y próxima acción. | Cerrados, desistidos, archivados y circuito histórico en solo consulta. |
| Expedientes pendientes de validación | Expediente activo en Pendiente de validación o Pendiente de revalidación, o con próxima acción Completar validación o Revalidar expediente. | Circuito histórico y expedientes fuera del indicador de activos. |
| Expedientes con disposiciones pendientes | Expediente activo del circuito por OP con al menos una OP no invalidada cuyo acto aún no existe o no está formalizado. Se incluye aunque un impedimento previo determine la próxima acción. | Actos históricos globales, OP invalidadas, expedientes con todas sus OP formalizadas y expedientes fuera del indicador de activos. |

Cada indicador cuenta trámites únicos. Los indicadores son independientes y pueden superponerse. Al pulsar uno se limpia el conjunto de filtros anterior y se muestra su bandeja correspondiente. Los indicadores conservan sus totales generales mientras se aplican filtros adicionales.

La antigüedad son días corridos en Argentina desde la fecha de ingreso de la solicitud o la creación del expediente. El orden inicial aplica urgente, alta, media, normal, baja y otras prioridades sin rango. Los empates se resuelven por antigüedad, número, tipo e identificador. Los expedientes derivados muestran la prioridad informada en su solicitud de origen y conservan filas independientes.

## Alertas y actividad

Las alertas usan la causa de la próxima acción efectiva. Los bloqueos cubren revalidación, vinculación de OP, selección y control de proveedor. Las inconsistencias cubren regularización de proveedor y revisión documental o contractual cuando el servicio vigente indica esa acción. Las solicitudes pendientes con prioridad alta o urgente se distinguen como prioridad. Se presenta una alerta por trámite y hasta ocho en la síntesis general. La antigüedad no representa un vencimiento.

La actividad muestra hasta ocho movimientos de la cronología existente. Las actuaciones de expediente provienen del historial persistido. Las altas y decisiones de solicitud reutilizan sus registros persistidos. Cuando el origen solo registra el día, se informa que la hora no está registrada. Consultar la Mesa no registra actuaciones.

La respuesta de la bandeja está paginada y PostgreSQL entrega las fuentes por lotes. El cálculo exacto todavía recorre el universo operativo para derivar próximas acciones; conviene medirlo con el volumen de producción antes de una ampliación a otros fondos.

## Verificaciones técnicas

- El ejecutor seguro aprobó 707 pruebas backend con PostgreSQL aislado en `sigdst_fc03_upgrade_test`. La prueba de la Mesa comprobó los cuatro indicadores, exclusión de terminales, cambios al registrar una decisión, filtros, paginación, alertas y actividad persistida. Sus datos específicos se revirtieron al finalizar.
- Pasaron 74 pruebas frontend, typecheck, build y `git diff --check`. El build conserva los avisos de `lucide-react` sobre directivas de módulo.
- Chrome al 100 %, a 1920 × 1080 y 1366 × 768, verificó indicadores y bandejas, búsqueda SUNA, navegación al trámite y al historial, conservación de filtros, recarga tras una notificación de mutación, ausencia de desplazamiento horizontal y distinción entre vacío y error. La prueba comprobó HTTP 401 para una consulta sin sesión.
- También pasaron las regresiones de navegador del visor y duplicados SUNA y del circuito de borradores de Fondo Compensador.

## Validación del operador

El 15/12/2026 el operador aprobó la revisión funcional y visual de los cuatro indicadores, la búsqueda por ID SUNA, la navegación, la conservación de filtros y posición de lectura y el acceso desde alertas y actividad reciente. Esta aprobación corresponde a la prueba manual.

1. Ingresar al entorno aislado en http://127.0.0.1:5174. Pulsar los cuatro indicadores y cotejar cada total con la bandeja sin filtros adicionales.
2. Buscar una solicitud por ID SUNA, abrir la decisión y regresar. Combinar tipo, fondo, prioridad y próxima acción. Verificar que los filtros y el orden se conserven.
3. Abrir un expediente desde la bandeja o una alerta. Verificar que se abra la sección u OP correspondiente. Consultar la actividad y comprobar el acceso al historial del trámite.
4. Usar un trámite ficticio reservado a MC-01 para registrar una actuación desde su pantalla habitual. Volver a la Mesa y comprobar la actualización de la bandeja y la actividad. Mantener los registros de validaciones anteriores en modo de consulta.

## MC-01-D · Revisión final

Las alertas de control administrativo del proveedor abren la OP correspondiente en **Control económico y contractual** y enfocan **Control administrativo del proveedor**. El acceso conserva los permisos y requiere que el operador ejecute el control desde su pantalla habitual.

La consulta de `FC03-C1-4f554e00-2edb-4d67-aea0-5ab0889b793d-CORREGIDO` se ejecutó en una transacción de solo lectura en `sigdst_fc03_upgrade_test`. El registro se originó en el fixture transaccional E21B. La preparación de la prueba inserta directamente una contratación de $1.000 y dos OP vigentes de $1.000 y $50. La prueba de regularización concurrente de numeración asigna el sufijo `-CORREGIDO` y conserva el registro ganador como evidencia. El saldo de −$50 y la ejecución del 105 % corresponden a esos datos. La auditoría dejó el expediente intacto.

Las rutas ordinarias de análisis, asociación e identificación de OP, y la modificación del importe contractual, verifican el acumulado al persistirlo. En una prueba independiente que se revirtió, la persistencia de emisión aceptó registrar un acto ficticio con saldo negativo ya existente y los demás controles satisfechos. FC03-FIX-01 incorporó el control faltante dentro de la transacción de emisión. Su regresión permitió consolidar MC-01. [Verificación del control de saldo](FC03_FIX_01_VALIDACION.md)

Continúa pendiente medir el tiempo de consulta con volumen de producción. El límite de la bandeja acota la respuesta, mientras que el cálculo de totales exactos y de próximas acciones recorre el universo operativo.

La regresión de MC-01-D aprobó 707 pruebas backend mediante el ejecutor seguro, 74 pruebas frontend, typecheck, build y los controles Git. Chrome comprobó la apertura de la pestaña de control y el foco en la tarjeta de proveedor de la OP en ambas resoluciones, sin ejecutar el control.
