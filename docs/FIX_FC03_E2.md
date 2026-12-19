# FIX FC 03-E2 — Sincronización, trazabilidad y coherencia

Estado: implementado en la rama `fix-integridad-economica-fc`; no aprobado para producción.

## Alcance

E2 consolida la lectura del estado actual desde el backend, registra nuevas actuaciones con el usuario autenticado, reconstruye el historial desde fuentes persistentes y alinea los indicadores de etapas, bloqueos económicos, ID SUNA, fondo interviniente, próxima acción y presentación de fechas. No modifica SAE, otros fondos, plantillas oficiales ni el generador DOCX.

## Cambios principales

- Las mutaciones exitosas publican un evento de refresco compartido. El coordinador agrupa eventos del mismo turno, vuelve a consultar lista y detalle desde el backend y descarta respuestas viejas mediante secuencias de petición. No usa recarga completa ni temporizadores.
- El backend propaga en el contexto de cada petición el ID y nombre del usuario autenticado. Las nuevas actuaciones de expediente, contratación, OP, validación, proveedor, disposición, formalización, cierre y archivo utilizan ese actor; no aceptan el autor elegido por el cliente.
- El timeline combina fuentes persistentes y evita repetir actuaciones reconstruidas. Incluye OP invalidadas y eventos administrativos persistidos, con actor legible y referencias a las entidades disponibles.
- Los indicadores se derivan de actuaciones efectivas y OP vigentes; las OP invalidadas no bloquean etapas. Se consideran múltiples OP y disposiciones.
- El análisis muestra bloqueos determinísticos (por ejemplo CUIT, duplicidad, identificación, contratación e importe) por separado de advertencias. Una recomendación favorable se suprime cuando existe un bloqueo.
- El resumen distingue expediente creado desde Solicitud de ingreso manual, conserva SUNA existente y deriva Fondo Compensador del tipo de trámite cuando corresponde.
- La próxima acción toma en cuenta formalización, cierre y archivo; el estado archivado dirige al historial y no ofrece avance.
- Las fechas se presentan como `DD/MM/AAAA`; las que tienen hora se muestran en formato de 24 horas y zona `America/Argentina/Buenos_Aires`.

## Persistencia y migración

La migración `20261130_0025_historial_expediente_persistente` agrega `historial_expedientes` con FK al expediente y al usuario, actor de presentación preservado, fechas de registración y administrativa, referencia de entidad/documento, motivo y detalle. Debe aplicarse en cada instalación antes de iniciar el backend de esta versión.

En esta tarea se aplicó únicamente a `sigdst_fc03_fresh_test`, previamente respaldada. La revisión quedó en `20261130_0025`. No se ejecutó migración contra `sigdst` ni contra otra base operativa.

Las actuaciones almacenadas sólo en memoria por el endpoint legado no se recuperan retroactivamente después de un reinicio; no se les atribuyen usuarios sin evidencia. Las actuaciones nuevas y el timeline persistido sí sobreviven al reinicio.

## Observaciones del cierre E2 original

Al cierre de E2 se había identificado que el registro genérico podía confirmarse en una transacción distinta de la operación de negocio. Esa observación se resuelve en el complemento E2.1 descrito a continuación.

No se creó una Solicitud ni una Decisión para el expediente manual FC03-A. No se alteró retrospectivamente el expediente `EXP-000001`. Las restricciones visuales completas de expedientes cerrados/archivados pertenecen a E3; el backend mantiene sus controles existentes.

## Validación

- Backend Python 3.12: 615 pruebas, resultado `OK`, ejecutadas con configuración forzada a `sigdst_fc03_fresh_test`.
- Frontend: `npm run typecheck`, `npm test` (3/3) y `npm run build` completados.
- PostgreSQL aislado: prueba de persistencia de historial y comparación de datos FC03-A antes/después; el fixture temporal se revirtió. La migración 0025 y su respaldo están documentados en el registro de la tarea.
- `git diff --check`: completado.

El build muestra avisos de `lucide-react` sobre directivas de módulo `use client`; no impiden el build.

## Reanudar prueba funcional

1. Abrir `http://127.0.0.1:5174` y autenticar con un usuario de prueba autorizado, preferentemente Secretario Técnico.
2. Buscar `033-PRUEBA-FC03-001/2026` o `EXP-000001`.
3. Confirmar que el expediente archivado muestra ID SUNA `999001`, Fondo Compensador, importe formalizado de $1.500.000, una OP vigente, la disposición `990001/2026` formalizada y las dos OP invalidadas con sus motivos.
4. Revisar timeline, actor, fechas y estado de etapas. El historial no debe ofrecer acciones de avance para el expediente archivado.
5. Ejecutar futuras pruebas FC03-B/FC03-C sólo con nuevos expedientes de prueba; no reabrir ni modificar los datos archivados de FC03-A.

Swagger está en `http://127.0.0.1:8001/docs`. En la sesión validada el backend se inició con la URL de `sigdst_fc03_fresh_test`; el servicio operativo en 8000 y el frontend operativo en 5173 no forman parte de esta instancia.

## Complemento FC03-E2.1 — Atomicidad e inmutabilidad del historial

- Los eventos derivados de cambios persistidos se agregan durante el `flush` de SQLAlchemy, en la misma transacción que la entidad de negocio. Si falla el evento o se revierte la operación, ambos cambios se revierten juntos.
- El servicio de historial reutiliza el evento que ya escribió la transacción para no duplicarlo en la respuesta de la API. Si falla una persistencia explícita, no deja un evento falso en la memoria del proceso.
- La migración `20261201_0026_historial_inmutable_atomico` vincula los eventos a su expediente y, cuando corresponde, al documento OP mediante FK restrictivas; exige acción y actor de presentación no vacíos y agrega un trigger que rechaza `UPDATE` y `DELETE` de eventos.
- La autoría conserva el usuario autenticado. Cuando el usuario ya no puede resolverse como fila, el historial conserva el nombre presentado y deja nulo el ID opcional, sin romper la relación.
- La interfaz de expediente archivado presenta cierre, desistimiento y archivo en formato `DD/MM/AAAA`, consistente con los demás estados.
- Base exclusiva: `sigdst_fc03_fresh_test`, revisión `20261201_0026`. FC03-A fue consultado en modo de solo lectura y conserva estado archivado, SUNA `999001`, 3 documentos, 1 contratación, 3 OP (2 invalidadas) y la disposición `990001/2026` formalizada.
- Verificación actual: regresión backend Python 3.12, 620 pruebas OK y 3 saltadas; pruebas de atomicidad/inmutabilidad PostgreSQL, 5 OK; frontend `typecheck`, 3 pruebas y `build` OK; `git diff --check` OK. El build mantiene advertencias de Rollup sobre directivas `use client` de `lucide-react`, sin impedirlo.

Incidente de aislamiento durante la validación: el primer intento de la suite completa no sobreescribió la URL cargada desde `backend/.env`, que apunta a `sigdst`. Tres trazas mostraron consultas `SELECT` fallidas por `documentos.contratacion_id` inexistente. No se ejecutaron migraciones ni escrituras deliberadas sobre esa base. Como no se contó con auditoría del servidor PostgreSQL para todo el proceso, no se certifica aquí la ausencia absoluta de cualquier efecto lateral de ese primer intento. Las ejecuciones posteriores se forzaron a `sigdst_fc03_fresh_test`; la regresión completa usó `default_transaction_read_only=on`.

La revisión conserva los cambios locales de la rama; no implica aprobación para producción. La lista detallada de observaciones complementarias mencionada en la solicitud no estaba disponible como archivo ni como texto en este hilo; se atendió la observación concreta de atomicidad que E2 había dejado pendiente.

## Subsanación de pendientes — barrera de pruebas

- Durante la ejecución original de E2.1, `0026` sí se aplicó a `sigdst_fc03_fresh_test`: se verificó `current_database()` y Alembic `20261130_0025`, se generó el respaldo `C:\Users\Usuario\AppData\Local\Temp\SIGD-ST_FC03-E2.1_20261201_0025.backup`, y luego se verificó revisión `20261201_0026` y conservación de FC03-A. La frase del informe anterior que podía entenderse como “no se aplicó durante E2.1” fue incorrecta. **En la presente subsanación no se ejecutaron migraciones ni conexiones PostgreSQL.**
- En la suite anterior se omitieron tres casos, todos los métodos de `HistorialAtomicidadPostgresTest`, porque `SIGD_ST_RUN_PG_INTEGRATION` no estaba habilitado durante la regresión general. Separadamente se ejecutó el módulo combinado de historial: dos pruebas unitarias sin DB y tres casos con PostgreSQL real. Esos tres fixtures se ejecutaron entonces sobre `sigdst_fc03_fresh_test`; para futuras pruebas con escritura se corrigió el destino a `sigdst_fc03_upgrade_test`, que no contiene FC03-A.
- Veinte módulos de persistencia de la suite usan SQLite `:memory:`. Las pruebas de dominio/servicios restantes son unitarias con dobles o repositorios simulados; no equivalen a integración PostgreSQL.
- La barrera nueva fue validada ahora con seis pruebas unitarias sin motor ni conexión. La suite completa y las pruebas PostgreSQL no se repitieron: no existe `backend/.env.test` ni `SIGD_ST_TEST_DATABASE_URL`, y el rol exclusivo `sigdst_fc03_test` no fue provisionado/verificado.
- Cobertura transaccional por ORM: expediente (alta, cierre, desistimiento, archivo y cambios generales), carga/invalidez/asociación/identificación de OP, contrataciones y modificaciones, disposición (emisión y formalización), validación administrativa, checklist físico, control de proveedor y selección/reemplazo. La escritura de esos eventos acompaña el `flush`/`commit` de su entidad. Acciones de análisis o extracción que no mutan esas entidades y decisiones asociadas sólo a una Solicitud no tienen por esta vía un evento de historial de expediente atómico; requieren tratamiento explícito y no se declaran cubiertas.
