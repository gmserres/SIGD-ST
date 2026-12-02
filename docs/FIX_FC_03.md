# FIX FC 03 — Integridad económica y contractual

## Modelo común

Un expediente puede reunir varias contrataciones. Cada contratación identifica
un proveedor del maestro, conserva su CUIT, objeto, fecha, responsable, importe
original y vigente, y tiene historial de cambios. Un proveedor puede aparecer
en más de una contratación del expediente. Este modelo pertenece al núcleo
común del SIGD-ST y puede reutilizarse en fondos futuros; el FIX no implementa
el módulo SAE.

Las contrataciones iniciales se guardan en la misma transacción que el alta del
expediente, también cuando éste se crea desde una Solicitud de Intervención.
Una falla de proveedor o de persistencia revierte el conjunto. Los endpoints de
alta exigen al menos una contratación para un nuevo expediente de Fondo
Compensador.

## Reglas de negocio

- Cada nueva OP se vincula a una contratación vigente del mismo expediente.
- El análisis conserva CUIT, número de OP e importe bruto decimal. El neto no se
  usa para comparar el saldo contractual.
- CUIT distinto bloquea la continuidad. Razón social distinta con CUIT
  coincidente produce advertencia.
- Si el análisis no obtiene un identificador de OP reconocible, el documento
  queda en `PENDIENTE_IDENTIFICACION`. No integra acumulados económicos, no
  puede generar Disposición y bloquea el cierre. Un responsable autorizado
  puede transcribir el número visible en el archivo original, confirmar esa
  verificación e indicar motivo; el sistema conserva documento, valor anterior
  y nuevo, método, motivo, usuario y fecha en `identificaciones_op`.
- No se admite repetir un número de OP vigente en el expediente. La restricción
  única PostgreSQL protege también contra solicitudes simultáneas.
- El bruto acumulado válido no puede exceder el importe vigente de su
  contratación. Las operaciones de carga, análisis y modificación bloquean la
  fila del expediente como punto común de serialización; las verificaciones
  transaccionales se ejecutaron en PostgreSQL aislado.
- Reducir un contrato por debajo del bruto de sus OP vigentes está prohibido.
  Las modificaciones guardan valor anterior, nuevo, motivo, fecha/hora y
  usuario. Sólo Administrador y Secretario Técnico pueden hacerlas.
- Una OP invalidada requiere motivo y registra fecha y usuario; se excluye de
  los acumulados y conserva el documento. Si tiene disposición emitida, la
  invalidación ordinaria se bloquea y requiere un procedimiento administrativo
  específico aún no definido.
- El cierre se controla por contratación y para el expediente, además de
  exigir disposiciones formalizadas. Una disposición no se anula ni se
  renumera mediante este FIX.

## Antecedentes históricos y migración

Alembic `20261126_0023` agrega `contrataciones`, `modificaciones_contractuales`
y metadatos económicos/auditoría en `documentos`. Las columnas documentales
históricas quedan sin vínculo, CUIT ni bruto; la migración no deduce contratos
desde OP. Una OP histórica puede asociarse mediante la acción explícita de
regularización, con rol autorizado, análisis renovado, CUIT coincidente,
disponibilidad contractual, actor y fecha de asociación. Se rechazan contratos
cerrados, OP ya asociadas, números duplicados, excesos y documentos con
disposición emitida.

Una migración descendente elimina las nuevas estructuras y metadatos; no debe
usarse como mecanismo de rollback después de ingresar información contractual.
Para recuperar, usar respaldo consistente de base y documentos y un
procedimiento aprobado.

## Alcance de validación de esta entrega

La regresión consolidada del 02/12/2026 ejecutó 630 pruebas backend con
`run_tests_safe.py` y las integraciones PostgreSQL habilitadas; los cuatro
casos PostgreSQL de historial, repetidos de forma independiente, finalizaron
`OK`. Las verificaciones usaron exclusivamente `sigdst_fc03_upgrade_test` para
escrituras. Typecheck, tres pruebas frontend, build y `git diff --check` también
finalizaron correctamente. El detalle, las revisiones de Alembic y las
salvedades de FC03-A están en
[`CONSOLIDACION_INTERMEDIA_FC03.md`](CONSOLIDACION_INTERMEDIA_FC03.md).

Estos resultados corresponden a bases aisladas. No certifican un despliegue
institucional ni reemplazan la planificación, respaldo restaurable y revisión
operativa requeridos antes de instalar la versión en una base institucional.
