# Consolidación intermedia FC03

## E5 — Persistencia durable de borradores de Disposiciones FC

**E5-A y E5-B.** La migración aditiva `20261209_0027` incorpora `borradores_disposicion` con un registro por OP, contenido completo, número propuesto, autores, fechas, versión, edición manual y estado. Generar escribe automáticamente. Guardar y regenerar controlan la versión y la regeneración requiere confirmación si reemplaza ediciones. La emisión comprueba el texto confirmado y la versión, revalida el origen y marca el borrador como `EMITIDO` en la transacción del acto. El editor conserva cambios locales ante conflictos, presenta los datos de último guardado y bloquea la emisión si el borrador está desactualizado.

**E5-C · Validación autenticada aprobada el 09/12/2026.** Expediente `033-PRUEBA-E5C-001/2026` (`EXP-000006`), SUNA ficticio `999006`, OP `990016/2026`, Disposición `990022/2026` e importe bruto de **$1.200.000,00**. Se aprobaron **12 de 12 pruebas funcionales**. Se verificaron generación, edición, guardado, recuperación tras recargar el navegador y reiniciar el backend, advertencia de regeneración, protección y descarte de cambios pendientes, emisión, formalización, cierre, archivo y consulta posterior. El expediente quedó archivado con **21 actuaciones**.

| Hora local | Actuación verificada |
| --- | --- |
| 18:10 | Generación del borrador, versión 1 |
| 18:16 | Guardado de modificaciones, versión 2 |
| 18:28 | Emisión y transición del borrador a `EMITIDO`, versión 3 |
| 18:32 | Formalización |
| 18:33 | Cierre y archivo |

**Integridad del Word.** Según la comparación externa informada por el usuario, los dos DOCX descargados antes y después del archivo son idénticos byte por byte. Ambos tienen **60.782 bytes** y SHA-256 `e1d92ad0b6c4fdf4864b03959055007f5495c3c1ecb17c450f5926b27948a5be`. En E5-D se comprobó que el Word definitivo existente tiene el mismo tamaño y hash, y que su proyección coincide con el texto del acto persistido. Los archivos aportados quedan fuera del repositorio.

**E5-D · Verificación final.** La auditoría de solo lectura en `sigdst_fc03_fresh_test`, revisión `20261209_0027`, verificó un único borrador y una única disposición vinculados a la misma OP. El borrador quedó `EMITIDO` en versión 3, con edición manual conservada y `990022/2026` como número propuesto y definitivo. Los autores de creación y última modificación corresponden a Secretaría Técnica de Prueba FC03. El historial contiene una generación, un guardado, una emisión, una formalización, un cierre y un archivo. Las consultas y la regeneración cancelada no añadieron eventos de borrador. La corrección de interfaz limita el aviso de formalización a la interacción en curso, con una regresión de navegador que vuelve a abrir el acto y consulta su estado archivado.

**N-01** sigue pendiente de instrucciones operativas de DGCyE.

## E4-B — Generación, emisión, descarga e integridad documental

La pestaña Disposiciones consulta los actos persistidos por expediente. La vista previa del borrador guardado utiliza una proyección del mismo generador Word, sin crear archivos ni emitir. El acto nuevo almacena la proyección del documento definitivo que se guarda al emitir. El circuito compara el texto enviado por la interfaz con el borrador guardado antes de emitir.

La descarga devuelve el archivo definitivo existente mediante el endpoint autenticado y respeta el nombre de descarga administrativo del backend. Las consultas de actos cerrados y archivados sirven sus archivos históricos sin regeneración. Si el archivo falta, se informa el error y se conserva la consulta del acto.

La plantilla de contenido del flujo real se alineó con los modelos aprobados en E4-A. Se eliminó la referencia al Art. 22 del P.B.C.P., se corrigieron los considerandos y artículos y se conservaron el diseño Word y la parametrización normativa. El artículo 2 incluye las retenciones informadas en la OP, incluida SUSS cuando corresponde, y sólo presenta forma de pago y CBU cuando están disponibles y el CBU cumple su validación.

**Validación funcional autenticada del 09/12/2026.** En la instancia aislada `sigdst_fc03_fresh_test`, el usuario verificó la generación y regeneración del borrador, la redacción institucional, la emisión, la descarga Word, el diseño aprobado en E4-A, la formalización, el cierre, el archivo y la descarga posterior desde el expediente archivado. Caso validado: expediente `033-PRUEBA-E4B-001/2026`, OP `990015/2026`, Disposición `990021/2026`.

**Integridad documental.** Según la comparación externa informada por el usuario, los DOCX descargados antes y después del archivo tienen **60.756 bytes** cada uno y son idénticos byte por byte. SHA-256 común: `6a66b9be828ab3b1c49f852bccdbe0bad48b8b363f94620580205f8af733e1c6`. Los archivos descargados quedan fuera del repositorio.

**Alcance de E4-B.** La persistencia durable de borradores y la revisión del botón «Guardar borrador» se trasladaron a E5. **N-01** sigue pendiente de instrucciones operativas de DGCyE.

**Verificación de consolidación.** Pasaron las 699 pruebas de backend con el ejecutor seguro y las integraciones PostgreSQL activadas en `sigdst_fc03_upgrade_test`, y las 72 pruebas de frontend. También pasaron el typecheck, el build y `git diff --check`.

## E4-A — Referencia Word definitiva

El maestro aprobado es `DISPOSICION_OFICIAL_FC_2026_BASE(1).docx`, con SHA-256 `9d77efa7d29fc2072f0789f2fc62aaf00b672d87d63df86741ec53c4a17427a0`. Es idéntico byte por byte a la copia sin sufijo usada para derivar `storage/templates/disposicion_fc_presentacion.docx`. La plantilla conserva el membrete, sus imágenes, los estilos, el tema y la configuración de sección. El texto administrativo de ejemplo se sustituye con el borrador de cada OP y las reglas de presentación de E4-A.

El usuario aprobó la revisión funcional y visual de E4-A. Word repaginó los cuatro modelos en dos páginas cada uno, con el artículo 2° y su tabla juntos. El caso NC-ND verificó un bruto de $825.000,00 y 491,95 UC con un valor de $1.677,00 por unidad. Se auditó la plantilla activa y se sanitizó la referencia histórica versionada. Los DOCX de demostración quedaron fuera del repositorio.

## Consolidación E3 · 08/12/2026

El usuario aprobó la revisión visual autenticada de Resumen, Contrataciones, Documentos, Validación, Disposiciones e Historial. En E3.3-E verificó la tabla de 85 actuaciones reales, el detalle desplegable, el acceso a una disposición y la recuperación del contexto original. Los filtros combinados devolvieron 1 de 85 actuaciones.

La consolidación incorpora el [Sistema de Diseño SIGD-ST v1.0](SISTEMA_DISENO_SIGD_ST.md), el encabezado común, los componentes reutilizables y los seis apartados rediseñados. La [hoja de ruta del Documento Maestro](DOCUMENTO_MAESTRO.md#7-hoja-de-ruta) registra los requisitos previos a producción, la puesta en funcionamiento institucional de Fondo Compensador y las prioridades posteriores. E4 sigue pendiente.

La regresión aprobó 685 pruebas de backend, incluida la integración PostgreSQL mediante el ejecutor seguro sobre `sigdst_fc03_upgrade_test`, y 70 pruebas de frontend. Pasaron el typecheck y el build de producción, que conserva los avisos de `lucide-react`. Se verificaron el rol de pruebas y la revisión `20261201_0026` antes de ejecutar la suite en el puerto local 5433. Los expedientes A–D permanecieron fuera de la ejecución.

## Consolidación técnica FC03-D · 07/12/2026

El usuario aprobó la prueba funcional manual de `EXP-000004` (`033-PRUEBA-FC03-004/2026`), realizada parcialmente con simulación Slow 4G. La auditoría de solo lectura en `sigdst_fc03_fresh_test` confirmó una contratación vigente de $2.000.000 por reparación de instalación sanitaria, las OP `990013/2026` ($800.000) y `990014/2026` ($1.200.000), dos disposiciones emitidas y formalizadas con el concepto contractual correspondiente y saldo cero. Se verificaron un checklist físico, dos controles de proveedor coincidentes y una validación administrativa vigente con dos anteriores invalidadas.

Las 34 actuaciones están persistidas con usuario identificado. El servicio devuelve 34 entradas, incluidas 17 que unifican la evidencia persistida con la reconstruida. Se cotejaron los IDs de historial y la relación documento–contratación–disposición. El expediente quedó cerrado a las 14:06:40 y archivado a las 14:07:15 de Buenos Aires.

### Correcciones y límites

- Se constató la equivalencia histórica entre la disposición `990009/2026.` de D y la `990009/2026` de C. Se conservan ambas tal como fueron emitidas. En nuevas emisiones se quitan espacios y puntos finales, se compara la forma canónica contra los números históricos y se serializa la reserva en PostgreSQL dentro de la transacción. La numeración sigue siendo manual. La protección de equivalencia opera en las rutas de escritura de la aplicación.
- Los registros HTTP de Slow 4G mostraron consultas repetidas de economía y de habilitación de proveedor para la misma OP, y una segunda consulta de habilitación de cierre tras el cambio de estado. Los pares demostrados comparten únicamente la petición en curso de la misma sesión, ruta y revisión. Cierre y archivo actualizan por el coordinador único. Las revisiones distintas y los reintentos conservan sus consultas independientes. Las peticiones CORS y las lecturas con resultados distintos permanecen.
- Se consolidan los avances F2-B, F2-C y F2-D. Se mantiene la protección de estados terminales, la validación administrativa autoritativa, el texto confirmado para emisión desde la interfaz y la vista previa y descarga autenticadas.

La regresión aprobó 685 pruebas de backend, incluida la integración PostgreSQL en `sigdst_fc03_upgrade_test`, y 32 pruebas de frontend. Typecheck, build de producción y `git diff --check` también pasaron. El build mantiene los avisos de `lucide-react`.

### Pendientes para FC03-E3

Aplican los pendientes gráficos enumerados en el cierre FC03-F1. Durante el rediseño, comprobar la legibilidad del estado de guardado, emisión y formalización, la continuidad visual del documento con latencia y la claridad del número detectado frente al número registrado. Repetir la medición de consultas con Slow 4G sobre el cliente consolidado. El duplicado histórico se conserva como evidencia de prueba y no se renumera.

## Cierre técnico FC03-F1 · 07/12/2026

Se registra la aprobación visual autenticada informada por el usuario para los historiales de B y C y el historial global de la Solicitud vinculada a C. El alcance es Fondo Compensador en el entorno aislado de pruebas.

La consulta de solo lectura a `sigdst_fc03_fresh_test` confirmó que A, B y C siguen archivados. A conserva 19 actuaciones reconstruidas y su archivo tiene precisión de día. B conserva 48 eventos persistidos y C conserva 85. El servicio representa cada evento persistido una sola vez, incluidas las tres altas contractuales de C y la secuencia de cierre, reapertura y cierre definitivo de B. Los motivos de invalidación, ampliación y reapertura siguen disponibles. El historial global reproduce las 85 actuaciones de C en el mismo orden, separadas de las actuaciones de la Solicitud. La decisión vinculada precede al alta y conserva su precisión diaria.

Las horas de registro del archivo se recuperan del historial persistido. En Buenos Aires fueron las 17:40:09 del 03/12/2026 para B y las 17:55:14 del 04/12/2026 para C. En A la evidencia disponible acredita solamente la fecha de archivo. Los registros históricos sin actor identificable siguen conservando esa limitación.

Se verificaron 673 pruebas del backend con el ejecutor seguro e integración PostgreSQL habilitada en `sigdst_fc03_upgrade_test`, además de typecheck, 16 pruebas de frontend, build de producción y `git diff --check`. El build conserva los avisos de `lucide-react` sobre `use client`. FC03-F1 no requiere migración.

### Pendientes para el rediseño gráfico FC03-E3

- Historial compacto mediante filas y detalles desplegables.
- Filtros y búsqueda de actuaciones.
- Formato monetario argentino.
- Presentación de CUIT y proveedores.
- Agrupación visual de eventos genéricos.
- Identificación de OP sin número registrado.
- Terminología comprensible para usuarios administrativos.
- Denominación «Historial de la Solicitud».

## Alcance y estado

Esta consolidación reúne el FIX FC 03 y los bloques FC03-E1 y E2.1-A/B/C, antes del inicio de FC03-B. Se implementó Fondo Compensador; no incorpora el módulo SAE ni aprueba el uso institucional o productivo.

## Funcionalidades incorporadas

- Contrataciones múltiples por expediente con proveedor, CUIT, objeto, importe original y vigente, estado, fecha y responsable; altas de expediente y contratos atómicas.
- Modificaciones contractuales trazables, límites respecto de OP válidas, importes monetarios decimales y saldos por contratación/expediente.
- OP vinculadas a una contratación. El backend contrasta CUIT, persiste CUIT y bruto analizados, rechaza duplicados y excesos, considera sólo OP vigentes y controla concurrencia.
- OP sin identificación confiable fuera del acumulado y de la emisión hasta regularización documentada; invalidación con motivo y trazabilidad, sin borrado físico.
- Disposición y formalización por OP, preservando controles del circuito y expedientes originados desde Solicitud o manuales.
- Historial administrativo asociado a transacciones de origen. Eventos persistidos se escriben en la misma transacción; migración 0026 impide actualización y eliminación de eventos.
- La aplicación de pruebas valida de forma cerrada el URL y el rol PostgreSQL antes de crear un motor. `run_tests_safe.py` usa sólo `backend/.env.test` y `sigdst_fc03_upgrade_test`.
- Interfaz contractual/económica, normalización visible de número de OP, fechas argentinas y modo de consulta para expedientes archivados.

## Migraciones

- `20261126_0023_integridad_contractual_fc`: modelo de contrataciones, modificaciones e identificación OP; sin inferir importes contractuales de datos de pago históricos.
- `20261130_0024_control_contractual_origen`: soporte de origen y controles asociados al circuito contractual.
- `20261130_0025_historial_expediente_persistente`: tabla de historial durable y relaciones.
- `20261201_0026_historial_inmutable_atomico`: integridad referencial y protección de inmutabilidad del historial.

Las validaciones PostgreSQL de esta consolidación deben apuntar a `sigdst_fc03_upgrade_test`, revisar `current_database()` y la revisión `20261201_0026`. La base `sigdst_fc03_fresh_test` conserva los datos de validación funcional FC03-A y se consulta sólo en lectura. `sigdst` queda fuera de todo el procedimiento.

## FC03-A y continuidad del historial

En la validación visual aprobada, FC03-A conserva 19 actuaciones visibles. La consulta de solo lectura de esta consolidación confirma que `historial_expedientes` no contiene filas propias para el expediente. La interfaz puede reconstruir actuaciones desde las entidades históricas de origen; esto no equivale a eventos persistidos en la tabla nueva. No se reescribieron ni atribuyeron retrospectivamente esas actuaciones. Durante FC03-B se debe comprobar que cada actuación nueva quede persistida en `historial_expedientes` junto con su usuario autenticado y que un rollback de la operación de origen revierta también el evento.

La base funcional mantiene el expediente archivado, 3 documentos (2 OP invalidadas y 1 vigente), 1 contratación y la disposición `990001/2026` formalizada. No alterar este registro durante pruebas posteriores.

## Pruebas y restricciones de ejecución

La suite completa debe ejecutarse exclusivamente mediante:

```powershell
cd backend
$env:SIGD_ST_RUN_PG_INTEGRATION = '1'
.\.venv-py312\Scripts\python.exe scripts\run_tests_safe.py
Remove-Item Env:SIGD_ST_RUN_PG_INTEGRATION
```

El ejecutor comprueba el destino de escritura autorizado y no usa `.env` como fallback. No ejecutar los módulos PostgreSQL directamente ni cambiar el destino del rol de pruebas. Las pruebas opt-in de historial usan PostgreSQL real.

Resultados de validación de esta consolidación:

- `run_tests_safe.py` con `SIGD_ST_RUN_PG_INTEGRATION=1`: 630 pruebas backend, `OK`, incluyendo PostgreSQL real sobre el destino aislado autorizado.
- Los módulos PostgreSQL de historial, repetidos explícitamente: 4 pruebas, `OK`. Incluyen atomicidad/rollback, rechazo de `UPDATE`/`DELETE` y fallas inyectadas para 10 operaciones críticas.
- Frontend: `npm run typecheck` OK; `npm test` 3/3 OK; `npm run build` OK; `git diff --check` se ejecuta al cierre antes del commit.
- El build conserva dos advertencias de `lucide-react` relacionadas con `use client`; no impiden el build.

## Salvedades conocidas

- FC03-A no tiene eventos propios en la tabla durable nueva aunque muestre 19 actuaciones derivadas; no hacer backfill automático ni atribuirlas retroactivamente.
- La persistencia de actuaciones nuevas debe comprobarse específicamente durante FC03-B, incluidos actor autenticado y atomicidad ante fallas.
- El build puede informar advertencias de directivas `use client` en `lucide-react`; revisar que el comando finalice correctamente.
- La rama conserva cambios locales hasta el commit de consolidación autorizado. Los documentos PDF ficticios de prueba y salidas bajo `tmp/` se excluyen mediante `.gitignore`, sin eliminarlos del disco. `backend/.env`, `backend/.env.test`, entornos virtuales, logs y respaldos no se versionan.
- No aplicar el stash de julio, cambiar de rama, publicar el commit, ejecutar FC03-B ni intervenir `sigdst` en esta etapa.
