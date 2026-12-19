# B22-CONS-01 · Consolidación intermedia

## B22-V01 aprobada funcionalmente

El Secretario Técnico completó B22-V01 el 19/12/2026 con dos escenarios. Se dan por validadas funcionalmente DF-05 y DF-06 en el alcance de la prueba. Esto no ratifica la configuración normativa para uso institucional. N-01, PRE-01-B2.2-B y las pruebas complementarias siguen abiertas.

| Entorno | Evidencia del operador | Comprobación técnica de solo lectura |
| --- | --- | --- |
| A · 5174/8001 · `sigdst_fc03_fresh_test` | Obsolescencia visible, texto y parámetros propuestos conservados, bloqueo visible y emisión deshabilitada. | `033-999/2026`, `DOC-000031`, `2026-62`, expediente `VALIDADO`, borrador `999/2026` versión 4, fecha 10/08/2026 e imputación 2026. Evaluador `FUNDAMENTO_INCOMPLETO`. Cero disposiciones. La UC ficticia abarca todo 2026 y conserva siete expedientes vinculados. |
| B · 5175/8002 · `sigdst_b22_df06_manual_test` (PostgreSQL 55436) | Generación, guardado, emisión, formalización, cierre, archivo y recuperación posterior del Word. | `SOL-2026-DF06`, SUNA sintético `999961`, `033-PRUEBA-DF06-001/2026`, `DOC-000006`, liquidación `2026-990061`, disposición `990061/2026`. Revisión `20261217_0035`, expediente `ARCHIVADO`, borrador versión 3 en estado `EMITIDO`, seis respaldos presentes con tamaño registrado. |

La fecha documental es 07/09/2026 y la fecha original de liquidación se conserva como 07/09/2026. El ejercicio de imputación 2026 está persistido tanto en el documento como en la disposición. La integración económica devuelve contratado, liquidado y formalizado por $430.000,00 y saldo $0,00. La UC de $1.677,00 produce 256,41 UC en pantalla.

Las 24 actuaciones persistidas coinciden en cantidad con la vista de historial, que identifica actor en las 24 entradas. Las actuaciones siguientes corresponden a Secretaría Técnica aislada DF-06, en hora argentina.

| Actuación | Hora del 19/12/2026 |
| --- | --- |
| Generación del borrador | 16:11:45 |
| Actualización del borrador | 16:14:28 |
| Emisión | 16:15:16 |
| Formalización | 16:19:07 |
| Cierre | 16:22:13 |
| Archivo | 16:23:38 |

## Integridad documental y controles

El acto `5b9d9cdb-9eaa-4ef6-932a-c1032145b33c` apunta a `exports/EXP-000001/DOC-000006/definitivas/5b9d9cdb-9eaa-4ef6-932a-c1032145b33c.docx` en el almacenamiento aislado de B. El Word persistido, los bytes devueltos por el manejador ordinario de descarga y ambos archivos de Descargas coinciden byte por byte. Los archivos locales `DISPOSICION_FC_990061-2026.docx` y `DISPOSICION_FC_990061-2026 (1).docx` tienen marcas locales de 16:15 y 16:25, respectivamente, coherentes con la emisión y la recuperación posterior al archivo.

- Tamaño común de las cuatro lecturas: **60.677 bytes**.
- SHA-256 común: `5a80e4e4d8805dcfb53bc3b830b0cee9f13c7ce625a21826ad164147edcc312c`.
- El manejador ordinario devuelve el archivo persistido mediante `FileResponse`, con comprobación de ruta privada. La auditoría lo invocó localmente con PostgreSQL en modo de solo lectura, sin abrir una sesión nueva en la base manual. El acceso HTTP autenticado posterior al archivo está respaldado por la validación del operador y sus archivos descargados. [Manejador de descarga](../backend/app/api/disposiciones.py)

Pasaron **86 pruebas dirigidas** mediante el ejecutor seguro y un clúster PostgreSQL temporal separado. Incluyen rechazo de reapertura de archivados, bloqueo de análisis y mutaciones contractuales ordinarias sobre estados terminales, rechazo de emisión sin efectos, descarga protegida y consulta histórica. Los controles de rechazo se ejecutaron con fixtures; sobre los casos manuales se hicieron consultas y lecturas de archivos. Ningún Word se regeneró.

## B22-INC-01 y decisiones DF-01 a DF-04

| Regla | Cobertura automatizada | Evidencia manual y pendiente |
| --- | --- | --- |
| Identidad SICOINCE y formatos | Encabezado, separación de OP ministerial, ausencia, ambigüedad y equivalencia de `AAAA-N`, `N/AAAA` y ceros iniciales. | B22-V01 confirma identificación `2026-990061` y deja fuera la OP ministerial. Equivalencias contrastadas en pruebas. |
| Ámbito, duplicidad y concurrencia | Rechazo transversal, independencia entre fondos y ejercicios, índice vigente y carrera real entre dos transacciones. | B22-V01 emplea una única liquidación. No incluyó duplicados concurrentes ni cambios de fondo. |
| Invalidación y sustitución | Motivo y actor, exclusión del acumulado, reutilización y vínculo al documento invalidado. El código bloquea la invalidación cuando hay una disposición vinculada. | B22-V01 no invalidó ni sustituyó documentos. El rechazo por disposición previa se constató en el servicio; no se ensayó sobre el caso archivado. |
| Propagación a la disposición | Se usa la identidad confirmada y se comprueba que coincida al persistir. Pruebas de generación, descarga y atomicidad. | Caso archivado y Word cotejado. La aceptación integral queda sujeta al protocolo complementario aprobado. |

Las pruebas correspondientes están en [Identidad de liquidación](../backend/tests/test_identidad_liquidacion_pago.py), [Integridad contractual](../backend/tests/test_integridad_contractual_fc.py), [Integraciones PostgreSQL de cierre](../backend/tests/test_cierre_contractual_postgres.py), [Archivos protegidos](../backend/tests/test_archivos_protegidos.py) y [Disposición definitiva](../backend/tests/test_disposicion_definitiva_por_op.py).

## Observaciones funcionales y UX

Se conservan B22-OBS-01 a B22-OBS-11 y su tratamiento en [B22-COR-01](PRE_01_B2_2_B_CONFIGURACION_INSTITUCIONAL.md#b22-cor-01--revalidación-y-continuidad). Se agregan hallazgos al registro existente, sin reasignar sus identificadores.

- **B22-OBS-01, residual.** Unificar el mensaje de exigencia de disposiciones formalizadas y la confirmación de completitud «no se esperan nuevas OP» con la denominación Liquidación de Pago.
- **UX-11, ruta y acción principal.** Cerrar y archivar se ofrecen en Próxima acción y en Completitud. Registrar formalización conduce al bloque de disposición, pero la pestaña inicial del modal es General. Mantener una sola acción principal contextual y transmitir al modal la sección solicitada. [Navegación](../frontend/src/utils/navegacionExpediente.ts) · [Modal](../frontend/src/components/disposiciones/ModalDisposicion.tsx)
- **UX-11, datos del borrador.** General toma ejercicio, imputación y fecha del acto emitido. El componente muestra «No registrado» sin acto. Texto de la disposición toma esos valores del borrador. Los datos persistidos están íntegros. La diferencia es semántica y el rótulo puede hacer que parezca una pérdida de datos. [Tarjeta de disposición](../frontend/src/components/disposiciones/DisposicionOPCard.tsx)
- **UX-12.** Validar todo el circuito FC a zoom 100 %, en 1920 × 1080 y 1366 × 768, con capturas reales. Evitar desplazamiento horizontal y reducir el vertical evitable. Usar grillas adaptativas de dos, tres o cuatro columnas según el contenido. Evitar campos breves y botones de ancho completo sin justificación. Reducir espacios y mensajes redundantes sin perder legibilidad. Priorizar una acción principal contextual.

Estas observaciones quedan diferidas a PRE-01-B4. No se implementaron cambios de interfaz.

## B22-V02 a B22-V06

El protocolo versionado menciona las cinco pruebas como pendientes, pero no contiene los enunciados, criterios ni datos específicos. La búsqueda en el repositorio y en el historial de la documentación no recuperó una matriz aprobada alternativa. La cobertura de la auditoría no se atribuye a identificadores sin una definición confirmada.

| Prueba | Objetivo, regla, precondiciones y resultado esperado | Cobertura, evidencia manual, datos y entorno | Dependencia y estado |
| --- | --- | --- | --- |
| B22-V02 | No documentados | Sin asignación verificable | Recuperar protocolo aprobado. Pendiente. |
| B22-V03 | No documentados | Sin asignación verificable | Recuperar protocolo aprobado. Pendiente. |
| B22-V04 | No documentados | Sin asignación verificable | Recuperar protocolo aprobado. Pendiente. |
| B22-V05 | No documentados | Sin asignación verificable | Recuperar protocolo aprobado. Pendiente. |
| B22-V06 | No documentados | Sin asignación verificable | Recuperar protocolo aprobado. Pendiente. |

Primero se necesita el protocolo aprobado. A continuación corresponde cruzar cada criterio con las 86 regresiones y la evidencia B22-V01 para ejecutar únicamente las brechas técnicas en fixtures aislados. Los controles administrativos, de redacción y de usabilidad que queden sin evidencia se reservan para Secretaría Técnica. N-01 permanece independiente y PRE-01-B4 queda diferida.
