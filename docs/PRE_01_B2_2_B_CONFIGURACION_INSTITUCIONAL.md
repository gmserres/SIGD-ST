# PRE-01-B2.2-B · Configuración institucional persistente

**Etapa cerrada técnica y funcionalmente.** B22-V01 a V06 y B22-INC-01 quedaron aceptadas tras la conformidad manual de V04 del 19/12/2026. Las instrucciones de los escenarios siguientes se conservan como registro histórico. N-01 permanece abierta y la aceptación de esta etapa corresponde a entornos de prueba. [Acta y matriz final](B22_CIERRE_01.md) · [Pendientes PRE-01-B4](PRE_01_B4_INVENTARIO_UX.md)

## Configuración

La migración `20261217_0034` crea un único registro institucional, con código de distrito `033`, Consejo Escolar de General Alvarado, Miramar, provincia de Buenos Aires, dependencia DGCyE, ARS y zona America/Argentina/Buenos_Aires. Inicializa el ejercicio administrativo 2026. El responsable puede seleccionar 2027 explícitamente y el valor elegido se conserva al reiniciar. Las cuatro funciones autenticadas consultan parámetros y UC. Administrador y Secretario Técnico administran los valores y acceden al historial. Cada cambio efectivo registra usuario, fecha, motivo y valores anteriores y nuevos en la misma transacción.

Administración permite consultar la UC histórica o por fecha, cargar configuraciones aprobadas con sus rangos y fijar el fin de la vigencia. Se valida que los intervalos no se superpongan. La operación de vigencia conserva los valores y rangos registrados y rechaza un cierre que excluya OP ya analizadas. Las referencias de expedientes anteriores sin fecha por OP impiden el recorte de su vigencia. Una instalación vacía no carga valores de UC.

El backend publica los códigos, etiquetas y disponibilidad de los fondos. Fondo Compensador conserva su circuito. El Word utiliza el lugar de emisión institucional y conserva el membrete y diseño E4. La interfaz usa la zona horaria configurada para presentar fechas y horas.

## Fondo Compensador

Expediente, contratación y disposición tienen ejercicios independientes. El expediente y la disposición toman como valor inicial el ejercicio institucional. La contratación toma el del expediente. Un año explícito al final del número manual con formato barra y cuatro dígitos debe coincidir con el ejercicio indicado. La diferencia entre los ejercicios de las actuaciones se informa como advertencia.

Para nuevas contrataciones, la OP registra la UC determinada por su fecha explícita de emisión en SICOINCE. Se usa el importe contractual vigente como base. El primer encuadre de la contratación queda registrado. Si una OP posterior cae en otro rango por un cambio de UC, se conserva el procedimiento contractual y se muestra la diferencia. Cada OP y disposición conservan el contexto UC aplicado, el importe base, el valor, la cantidad, la resolución, el organismo emisor, la moneda, las vigencias y las referencias del encuadre.

El artículo 4° toma el ejercicio informado por la OP o el que el operador confirma expresamente cuando el dato falta o resulta ambiguo. Se reconocieron probadamente etiquetas «Ejercicio» con el valor en la misma línea o en la siguiente. Nunca se deduce de los números o fechas de los documentos. La fecha documental parte de la fecha de emisión de la OP, queda editable antes de emitir y se conserva junto con el ejercicio de imputación al regenerar. El acto emitido también conserva por separado el instante de emisión.

La emisión exige la configuración aplicable y el fundamento documental aprobado para Factura Conformada. Los procedimientos sin fundamento completo quedan bloqueados. Se mantiene pendiente ratificar en N-01 el criterio temporal de la UC y el alcance de los procedimientos habilitados. No se incorpora el Decreto 2147/2026. La compatibilidad de consultas de actuaciones anteriores conserva sus referencias históricas cuando existen. Según DI-001 la instalación institucional será nueva y los ejemplos son descartables.

## Verificación

Se aplicó Alembic desde un esquema PostgreSQL vacío, con identidad institucional y sin UC ficticia. La regresión en `sigdst_fc03_upgrade_test` pasó 724 pruebas. Después pasaron 21 pruebas dirigidas, incluidas las de permisos efectivos, vigencias que cruzan el año, no reclasificación de un contrato, conservación de fecha e imputación al regenerar y regresión de emisión y Word. Pasaron 75 pruebas frontend, typecheck, build y `git diff --check`.

El entorno de revisión manual está disponible en `http://127.0.0.1:5174` con backend del puerto 8001 conectado a `sigdst_fc03_fresh_test` en la revisión `20261217_0034`. Se cotejaron parámetros y UC por API con Administrador antes y después de reiniciar exclusivamente el backend. Para la validación funcional, consultar Administración y ensayar una OP con fecha y ejercicio explícitos y otra con imputación pendiente de confirmación. La habilitación institucional de la UC requiere los valores y fundamentos aprobados.
En Chrome se verificó el acceso autenticado a Administración, el código de distrito 033, la zona institucional y la consulta de vigencias. La comprobación de interfaz no guardó cambios. El circuito completo con una nueva OP queda para validación funcional manual.

## B22-COR-01 · Revalidación y continuidad

**B22-CONS-01.** B22-V01 quedó aprobada funcionalmente el 19/12/2026 mediante los escenarios negativo y positivo. DF-05 y DF-06 quedaron validadas para la prueba. La auditoría confirmó el caso positivo archivado y la identidad binaria del Word antes y después del archivo. El escenario negativo conserva el borrador versión 4 y su bloqueo. El procedimiento siguiente conserva los pasos de preparación y validación como referencia histórica. Para continuar se deben recuperar las definiciones aprobadas de B22-V02 a V06. PRE-01-B2.2-B y N-01 siguen abiertas. [Auditoría y registro UX](B22_CONS_01_AUDITORIA.md)

La validación B22-V01 llegó al borrador. El intento de emitir `999/2026` verificó el control negativo `FUNDAMENTO_INCOMPLETO`. Se conserva `033-999/2026` (`EXP-000010`), liquidación `2026-62`, `DOC-000031`, borrador versión 4 y sin disposición.

| Observación | Tratamiento |
| --- | --- |
| OBS-01 | Terminología de liquidaciones en documentos, proveedor, análisis, acciones y disposición. Se conservan los nombres técnicos y los documentos emitidos. |
| OBS-02 y 06 | Antes del control, se indica analizar o identificar según los datos persistidos. La apertura del detalle consulta el control existente. El registro del control requiere una acción explícita. Al actualizar una evaluación favorable corresponde preparar el borrador. No se pudo atribuir el retraso observado a una causa adicional. |
| OBS-03 a 05 | La cantidad usa dos decimales de presentación. La base contractual, el valor unitario y la vigencia se muestran por separado. La recomendación económica remite a los demás requisitos de emisión. |
| OBS-07 | Aviso contextual de imputación, dato documental obligatorio cuando existe y confirmación manual cuando falta. El borrador puede guardarse antes de quedar apto para emitir. |
| OBS-08 y 09 | CUIT institucional en borradores nuevos y encabezados de la vista transitoria tomados del texto, sin duplicarlos. |
| OBS-10 | DF-05 aprobó «EL CUERPO DE CONSEJEROS ESCOLARES DEL DISTRITO DE GENERAL ALVARADO», seguido de «DISPONE». Implementada en los nuevos borradores, la vista previa y el Word. Validada manualmente en V04. |
| OBS-11 | El botón consulta el evaluador general de emisión. Presenta el impedimento antes del clic, mantiene la edición disponible y conserva la evaluación obligatoria del servidor. |

1. Ingresar con Secretaría Técnica en el frontend aislado y abrir `033-999/2026 → DOC-000031 → Disposición → Texto de la disposición`.
2. Comprobar el mensaje de fundamento incompleto y el botón de emisión deshabilitado. Verificar versión 4, fecha 10/08/2026 e imputación 2026. Conservar el caso sin guardar cambios.
3. Para el caso positivo, DF-06 autorizó una configuración de prueba de ejercicio 2026, UC $1.677,00 y Factura Conformada, artículo 18, apartado 1, inciso C del Anexo I del Decreto 59/2019 reglamentario de la Ley 13.981. La [Resolución OPC 54/2025](https://normas.gba.gob.ar/documentos/0nd3wRfr.pdf) respalda el valor y el [texto del Decreto 59/2019](https://test.normas.gba.gob.ar/documentos/bYwjdtgJ.html) respalda el encuadre histórico. La configuración inicial del repositorio contiene ese valor y rango. N-01 conserva el análisis institucional, incluido el [Decreto 2147/2026](https://normas.gba.gob.ar/documentos/B72eW1cR.html).
4. La configuración ficticia de `sigdst_fc03_fresh_test` abarca todo 2026 y tiene siete referencias de expediente. El servicio impide superponer vigencias y recortar una configuración con esas referencias. Se conservó esa base y el caso positivo se preparó en la instancia separada autorizada, descrita abajo.
5. Revisar el borrador y la fórmula de DF-05, comprobar la habilitación, emitir, descargar y cotejar el Word, formalizar, cerrar, archivar y comparar la descarga posterior. Continuar con B22-V02 a B22-V06. La emisión positiva manual sigue pendiente.

Al consultar el escenario negativo después de DF-05, el borrador guardado permanece en versión 4. La plantilla nueva cambia la huella de origen y la consulta lo señala como desactualizado. Se conserva como evidencia sin regenerarlo. El evaluador mantiene `FUNDAMENTO_INCOMPLETO` y el caso sigue sin disposición.

### Entorno manual positivo DF-06

| Entorno | Frontend | Backend | Base |
| --- | --- | --- | --- |
| A · Negativo | http://127.0.0.1:5174 | http://127.0.0.1:8001 | `sigdst_fc03_fresh_test` |
| B · Positivo | http://127.0.0.1:5175 | http://127.0.0.1:8002 | `sigdst_b22_df06_manual_test`, clúster local independiente en 55436 |

La base B se verificó vacía antes de ejecutar Alembic hasta `20261217_0035`. Se inició el mismo código backend en una copia separada con sus plantillas Word y un directorio exclusivo para expedientes y exportaciones. El frontend usa un proxy local de mismo origen hacia 8002. Se inicializó el distrito 033, ejercicio 2026 y ARS mediante Alembic. La carga existente `python -m app.commands.cargar_configuracion_uc_inicial` registró **Resolución OPC 54/2025, UC $1.677,00, vigencia desde 13/03/2025**. Hay una sola configuración vigente y el rango aplicado es Factura Conformada, artículo 18, inciso C, referencia Ley 13.981. El uso corresponde al escenario de prueba autorizado por DF-06.

Las cuentas nominativas de prueba y el mecanismo repetible de preparación se dejaron en el directorio local del entorno `SIGDST-DF06-*`. El script `preparar-df06.py` verifica la identidad y revisión de la base y usa la API autenticada para registrar datos sintéticos. `acceso-manual.txt` contiene las credenciales locales. Ambos archivos quedan fuera del repositorio. Se creó una solicitud manual vinculada al establecimiento ficticio, decisión favorable de Fondo Compensador, contratación, proveedor y cinco PDFs sintéticos de respaldo, con checklist y validación vigentes.

| Dato | Valor |
| --- | --- |
| Solicitud | `SOL-2026-DF06`, referencia SUNA sintética `999961` |
| Expediente y establecimiento | `033-PRUEBA-DF06-001/2026` (`EXP-000001`), `EP DF06 PRUEBA` |
| Contratación | `afc16de8-d9e9-4fa8-a7b1-5d0ed26fa8a2`, reparación de instalación eléctrica, $430.000,00 |
| Proveedor | PROVEEDOR FICTICIO DF06, CUIT 30-99999999-5, control `COINCIDE` |
| Liquidación | `DOC-000006`, `2026-990061`, fecha 07/09/2026, bruto $430.000,00 |
| Resultado | Saldo $0,00, 256,41 UC en pantalla, imputación explícita 2026 |
| Estado | `VALIDADO`, habilitación de proveedor `HABILITADO`, habilitación general favorable sin motivos. Sin borrador, emisión, formalización, cierre ni archivo. |

1. En A, verificar el aviso normativo y el botón deshabilitado para `033-999/2026`, `DOC-000031`. Conservar el borrador versión 4 aunque indique desactualización.
2. En B, iniciar sesión con Secretaría Técnica DF-06 y abrir `033-PRUEBA-DF06-001/2026`. Elegir `DOC-000006` y **Preparar Disposición → Generar borrador de Disposición**.
3. Revisar la fórmula de DF-05, la liquidación canónica del artículo 2°, la fecha propuesta 07/09/2026 y la imputación 2026 del artículo 4°. Ingresar una numeración de prueba disponible, por ejemplo `990061/2026`, y guardar. Verificar la habilitación antes de emitir.
4. Si coincide la revisión, emitir manualmente, descargar el Word, cotejarlo, formalizar, cerrar y archivar. Confirmar la descarga posterior y el historial. Continuar B22-V02 a B22-V06. Estas operaciones quedan pendientes de la validación del Secretario Técnico.

La prueba dirigida del endpoint usa el evaluador general real con datos y persistencia de prueba. Comprueba el rechazo antes de generar el Word o registrar actuaciones, y la admisión cuando el encuadre del fixture es compatible. Las regresiones PostgreSQL verifican la persistencia, y Chrome comprobó el bloqueo anticipado y el guardado a 1920 × 1080 y 1366 × 768. La comprobación de solo lectura en el entorno manual confirmó `FUNDAMENTO_INCOMPLETO`, versión 4 vigente como borrador y cero disposiciones. Backend y frontend respondieron HTTP 200. B22-COR-01 no incorpora migraciones.

**UX-11** queda para PRE-01-B4. Preservar el contexto de la liquidación y navegar directamente a la próxima acción.

**UX-12** queda para PRE-01-B4. Evaluar el circuito FC a 1920 × 1080 y 1366 × 768 al 100 % de zoom, con capturas reales. Usar grillas y formularios compactos adaptables según el contenido, sin desplazamiento horizontal innecesario. Reducir desplazamiento vertical, redundancias y tarjetas sobredimensionadas. Mantener legibilidad, jerarquía y accesibilidad de acciones. Tomar como referencia las ventanas compactas de Liquidación y Disposición.

**N-01** deberá verificar la adecuación de la exigencia de Factura Conformada, artículo 18, inciso C y referencia a Ley 13.981 y su compatibilidad con otros procedimientos. Se conserva íntegra la evaluación actual.

## B22-INC-01 · Identificación de Liquidaciones de Pago

SICOINCE informó dos identificadores en el PDF de referencia. El extractor recuperaba ambos, pero el servicio contractual utilizaba la Orden de Pago ministerial como número del pago distrital. El PDF estaba cargado y el documento seguía pendiente de identificación. La revisión de lectura no encontró un análisis persistido, por lo que no se atribuye ese estado a una falla del lector de PDF.

| Decisión | Aplicación |
| --- | --- |
| DF-01 | La identidad vigente es única por distrito, fondo y número canónico, que incluye ejercicio y correlativo. El índice parcial de PostgreSQL abarca todos los expedientes. Un bloqueo transaccional por clave coordina el alta y la invalidación y permite devolver el expediente de la liquidación que ya está vigente. |
| DF-02 | La identificación automática parte del encabezado Liquidación de Pago Nro. Los valores `2026-62`, `62/2026` y `2026-00062` representan la misma identidad. Se guarda el valor original. Si el encabezado falta o es ambiguo, la identificación queda pendiente y puede confirmarse manualmente con motivo y responsable. La OP ministerial se conserva como dato separado de la extracción, sin uso funcional en FC. |
| DF-03 | Se conserva el motivo, el actor y la fecha de invalidación. Una liquidación invalidada sale del acumulado. Una nueva identificación de la misma clave puede realizarse en otro expediente y conserva un vínculo al documento invalidado anterior. Una disposición emitida impide la invalidación ordinaria. |
| DF-04 | El artículo 2° dice «librar Liquidación de Pago N°» seguido del número canónico confirmado. El borrador toma el número del documento persistido y la transacción de emisión comprueba esa misma identidad. El Word histórico se sigue recuperando desde el archivo emitido. |

La migración incremental `20261217_0035` agrega el ámbito, el texto original y la referencia de sustitución al documento. Conserva las filas anteriores sin inferir identidades a partir de valores históricos. `tipo=OP`, `numero_op`, `documento_op_id`, las rutas `/documentos/op` y `/analisis-op` y los códigos de eventos `OP_*` conservan su denominación técnica por compatibilidad. En registros nuevos, `numero_op` representa la clave canónica de la Liquidación de Pago. En análisis, `orden_pago` conserva el origen ministerial. La plantilla FC utiliza `LIQUIDACION` y deja de exponer `ORDEN_PAGO` como variable de pago.

DI-001 sigue vigente. UX-12, el aprovechamiento horizontal y vertical de formularios y tablas, queda diferida para PRE-01-B4. N-01 mantiene pendiente la adecuación normativa y el alcance de procedimientos. La aceptación posterior se registra en el [acta de cierre](B22_CIERRE_01.md).

La instalación limpia llegó a `20261217_0035` en un clúster PostgreSQL temporal. Pasaron 732 pruebas backend con el ejecutor seguro y las integraciones PostgreSQL, incluidas la concurrencia y la regresión de emisión, y 76 pruebas frontend. Pasaron typecheck, build y `git diff --check`. La migración incremental también se aplicó en `sigdst_fc03_fresh_test`. La lectura anterior y posterior confirmó el documento de referencia pendiente, con la asociación contractual y el historial intactos y cero disposiciones. Una lectura directa del PDF recuperó `2026-62`, `OP 1/2026` y el bruto de $430.000,00, sin persistir el análisis del caso. Se reinició únicamente el backend aislado del puerto 8001 y se comprobó su sesión efectiva en esa base. El frontend 5174 y el backend 8001 respondieron HTTP 200. El backend rechazó con HTTP 401 un token de prueba inválido y devolvió el encabezado CORS para el frontend aislado.

### Continuidad de B22-V01 desde el paso 6

**Precondiciones.** Entorno aislado `sigdst_fc03_fresh_test`, revisión `20261217_0035` y backend de pruebas con el código actualizado. Ingresar con una cuenta habilitada de Secretaría Técnica. Abrir `033-999/2026` (`EXP-000010`), Fondo Compensador. Usar el PDF SICOINCE ya adjunto como `DOC-000031`. El paso 6 comienza con ese documento pendiente de identificación. No cargar una segunda copia para retomar el caso.

| Paso | Operación del responsable | Resultado esperado |
| --- | --- | --- |
| 6 | Seleccionar el documento y ejecutar **Analizar Liquidación de Pago**. | Identidad `2026-62`, bruto $430.000,00, fecha de emisión 07/08/2026, UC $1.677,00 y 256,41 UC a dos decimales. El saldo es $0,00 tras computar la liquidación. `OP 1/2026` queda fuera de la identidad. |
| 7 | Revisar el control del proveedor y los requisitos documentales. Generar el borrador. Cotejar y confirmar el ejercicio de imputación con el respaldo presupuestario del pago. Revisar la fecha propuesta y, si corresponde, ajustarla antes de emitir. | El PDF por sí solo no aporta ejercicio de imputación explícito. El sistema exige confirmarlo. La fecha se propone como 07/08/2026 y permanece editable. El artículo 2° identifica `2026-62` y el artículo 4° usa el ejercicio confirmado. |
| 8 | Confirmar la versión del borrador y emitir una vez con la numeración autorizada para la prueba. Descargar el Word y verificar artículos 2° y 4°. | Una sola disposición vinculada a la liquidación. Las operaciones de emisión duplicada e invalidación directa quedan bloqueadas. |
| 9 | Registrar la formalización, cerrar y archivar conforme al circuito de validación. Volver a descargar el Word. | El historial conserva las actuaciones con sus responsables. Los bytes del Word recuperado tras el archivo coinciden con los del Word descargado al emitir. |

Como contraste, usar expedientes descartables separados del caso principal para comprobar las equivalencias de formato, el rechazo transversal que señala al expediente titular, la admisión de números distintos con igual OP ministerial y la sustitución tras invalidación antes de emitir. Registrar resultado, responsable y hora de cada comprobación. El caso queda aprobado cuando se verifican todos los resultados de la tabla y los contrastes aplicables.
