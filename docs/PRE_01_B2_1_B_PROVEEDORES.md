# PRE-01-B2.1-B · Adecuación institucional de proveedores

El maestro mantiene un UUID permanente y un CUIT único incluso si el proveedor está inactivo. Administrador y Secretario Técnico pueden registrar, modificar la razón social, desactivar, reactivar y consultar el historial del maestro. Los cuatro roles autenticados pueden consultar el catálogo. El Operador conserva la selección de proveedores activos en los circuitos en los que tiene autorización.

La API valida el CUIT en el alta y la reactivación. Acepta once dígitos ASCII, con o sin guiones, los guarda sin guiones y controla el dígito verificador. El control matemático no acredita inscripción ni habilitación ante ARCA. PostgreSQL aplica el formato y la unicidad y rechaza modificaciones de CUIT y UUID. La razón social admite de 1 a 255 caracteres tras recortar espacios exteriores.

Las escrituras de razón social y estado bloquean la fila de proveedor y cambian únicamente el campo de la operación. Se solicita un motivo para ambos cambios. El alta y cada cambio efectivo escriben, en la misma transacción, una actuación con proveedor, fecha y hora, actor, valores y motivo cuando corresponde. El historial usa la misma protección de solo anexado que el historial de expedientes. Repetir una operación sin cambio efectivo no genera otra actuación.

Las nuevas contrataciones conservan UUID, CUIT y razón social contemporánea. Las consultas contractuales y la identificación del proveedor de la OP reutilizan esa razón social histórica. El estado de habilitación se consulta en el maestro. Las contrataciones anteriores sin razón social registrada se muestran como tales. Según DI-001, no se reconstruyeron nombres ni se reescribieron disposiciones emitidas.

La migración incremental `20261217_0033` se verificó desde un esquema PostgreSQL vacío en el clúster aislado. Pasaron 720 pruebas de backend mediante el ejecutor seguro y 74 pruebas frontend, typecheck y build. La regresión verifica permisos con autenticación real del aplicativo, CUIT, duplicación, motivo, concurrencia, rollback del historial, inmutabilidad, conservación del nombre contractual y rechazo de nuevas contrataciones con proveedor inactivo.

Quedan fuera de la etapa los datos de contacto y bancarios, la importación masiva y el rediseño de Administración. Las mejoras visuales se acumulan para PRE-01-B4.

El entorno de validación manual quedó en `sigdst_fc03_fresh_test` con revisión `20261217_0033`. Respondieron frontend, backend, listado de proveedores e historial con la cuenta Administrador de prueba. Uno de los proveedores de ejemplo preexistentes tiene un dígito verificador inválido. La migración no lo corrigió ni generó historial retroactivo. La prueba funcional de alta y reactivación debe utilizar un proveedor sintético con CUIT matemáticamente válido.

## Validación final del 17/12/2026

El operador aprobó cuatro pruebas funcionales. Verificó el rechazo de un CUIT con dígito incorrecto, el alta válida, el rechazo de duplicados, la edición de razón social, el filtro de inactivos, la reactivación y la consulta del historial con fecha, responsable, datos anteriores y nuevos y motivo.

En `sigdst_fc03_fresh_test` se verificó en solo lectura el proveedor de prueba `30999999995`, UUID `52d60e01-2c98-4053-abdf-b6abe0875b9d`. Está activo y su razón social vigente es «PROVEEDOR PRUEBA B21 DEFINITIVO». La contratación de $500.000 del expediente `033-PRUEBA-B21-001/2026` guarda el mismo UUID y CUIT y la razón social histórica «PROVEEDOR PRUEBA B21 MODIFICADO». El expediente no tiene OP ni disposiciones.

El historial contiene cinco actuaciones del Administrador de prueba PRE-01-B1, en orden cronológico. Se comprobó el motivo en los cuatro cambios posteriores al alta.

| Hora argentina | Actuación |
| --- | --- |
| 18:26:45 | Alta de PROVEEDOR PRUEBA B21 |
| 18:28:29 | Cambio a PROVEEDOR PRUEBA B21 MODIFICADO |
| 18:29:58 | Desactivación |
| 18:30:44 | Reactivación |
| 18:34:27 | Cambio a PROVEEDOR PRUEBA B21 DEFINITIVO |

### B21-I01 · Presentación de fecha y hora

La reactivación se almacenó como `timestamp with time zone` a las `21:30:44 UTC`, equivalentes a las `18:30:44` en Buenos Aires. El formateo anterior usaba las preferencias del navegador para el ciclo de 12 o 24 horas y su zona local. Se reutilizó el formateador institucional con segundos y ciclo fijo de 24 horas en `America/Argentina/Buenos_Aires`. No se modificaron las fechas almacenadas.

Se ratifica DI-001. La futura instalación institucional comenzará con una base nueva y los datos de validación actuales son descartables.

### Mejoras diferidas a PRE-01-B4

- Ampliar el modal de historial para evitar el desplazamiento horizontal en las resoluciones objetivo.
- Mostrar un botón de cierre visible.
- Unificar las acciones con el maestro de establecimientos.
- Usar la terminología «Desactivar» y «Reactivar».
- Organizar Administración con pestañas para reducir el desplazamiento vertical.

Los datos contractuales y las cinco actuaciones coincidieron antes y después del reinicio exclusivo del backend. Frontend y backend respondieron HTTP 200. La regresión dirigida de B21-I01 pasó con la zona local del proceso configurada en Asia/Tokyo, además del typecheck, build y `git diff --check`. La suite backend completa no se repitió.

La etapa quedó consolidada con la validación funcional y técnica del 17/12/2026. [Registro de cierre y pendientes de PRE-01-B4](PRE_01_B2_1_D_VALIDACION.md)
