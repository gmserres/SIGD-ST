# PRE-01-B1 · Catálogo de establecimientos

El catálogo PostgreSQL tiene un UUID interno estable y conserva las bajas lógicas para mantener las referencias históricas. La administración requiere el rol Administrador. Las consultas operativas ofrecen establecimientos activos. Alembic incorpora la tabla vacía en `20261216_0029` sobre `20261215_0028`.

## Padrón y carga inicial

El [padrón institucional de General Alvarado](../datos-institucionales/establecimientos/general-alvarado.csv) es el CSV UTF-8 conciliado con el Excel corregido. Se incluye como fuente para carga manual en **Administración → Establecimientos**. El arranque y las migraciones dejan el catálogo vacío en instalaciones nuevas.

La revisión informa filas válidas, advertencias y errores, incluidos duplicados dentro del lote y códigos ya registrados aunque estén inactivos. La confirmación vincula el archivo revisado por huella SHA-256 y revalida contra PostgreSQL. Se guardan todas las filas activas en una sola transacción si el lote completo es válido. Se admite coma o punto y coma, con un límite de 2 MiB o 5000 filas.

## PRE-01-B1.1 · Adecuación al padrón

La revisión `20261217_0030` renombra el código existente a `clave_provincial`, permite dejarlo pendiente y agrega `cuee`, `nivel`, `direccion`, `localidad` y `ambito`. Los dos identificadores se guardan como texto y admiten nulos. PostgreSQL garantiza su unicidad aun para registros inactivos. Se preservan las abreviaturas de solicitudes y expedientes y los UUID del catálogo. El esquema modela cada anexo como un registro.

El CSV usa `clave_provincial;cuee;nombre_completo;nombre_abreviado;tipo;numero;nivel;direccion;localidad;ambito`. Los campos obligatorios del importador son denominación, abreviatura y tipo. Las claves o CUEE pendientes producen advertencias, los duplicados bloquean el lote. La revisión incluye un resumen y hasta 20 filas de vista previa. El lote solo se persiste al confirmar el archivo revisado.

### Normalización del padrón de General Alvarado

Se cotejaron las 54 filas del CSV contra el Excel corregido adjunto, registrado localmente como `ESTABLECIMIENTOS.xlsx`. Contiene 54 filas, 54 claves únicas y 53 CUEE informados y únicos. El único CUEE vacío corresponde a `033AE001`. Se derivaron el tipo y la abreviatura con la correspondencia indicada y se cotejó el número de la clave con el declarado en la denominación. Los institutos se identificaron como ISFDyT N° 81 e ISFT N° 194 según la instrucción institucional. Se ajustó la presentación de las localidades, el nivel y el ámbito para coincidir con el formulario. Se mantuvieron las denominaciones y direcciones del Excel, incluidos sus errores ortográficos de origen.

El archivo fuente del padrón se incorpora como CSV y queda disponible para la futura carga institucional controlada.

La revisión `20261217_0031` amplía Tipo a 120 caracteres para conservar denominaciones del padrón como «Centro Educativo para la Producción Total». La versión anterior admitía 40 caracteres.

En la base PostgreSQL aislada `sigdst_fc03_upgrade_test` se aplicaron las revisiones hasta `20261217_0031`. Pasaron 716 pruebas backend con el ejecutor seguro y 74 pruebas frontend, además del typecheck y el build. En Chrome se verificaron con datos sintéticos el catálogo, la selección SUNA y la revisión en dos pasos del CSV a 1366 × 768 y 1920 × 1080. La carga manual del CSV se verificó posteriormente en la base funcional aislada.

## PRE-01-B1.2 · Referencias institucionales

La migración incremental `20261217_0032` agrega `solicitudes_intervencion.establecimiento_id` como referencia opcional al UUID del catálogo. Crea también `expedientes_establecimientos`, con una clave por par expediente-establecimiento y una abreviatura histórica por vínculo. Un expediente manual puede seleccionar varios establecimientos o conservar un texto descriptivo si no selecciona ninguno. El expediente derivado hereda el UUID y la abreviatura de la solicitud, si existe una referencia explícita.

Las altas manuales y SUNA enviadas desde el formulario usan el selector activo. La API conserva el alta manual por texto para clientes anteriores, sin resolver ese texto contra el catálogo. La compatibilidad de altas SUNA por abreviatura se limita a una coincidencia activa e inequívoca durante el registro nuevo. El repositorio verifica y bloquea las filas del catálogo durante la transacción de alta, compartiendo el bloqueo con los cambios de estado. Las claves foráneas impiden eliminar establecimientos vinculados. Una vez desactivados, se conservan los vínculos existentes y se rechazan los nuevos, incluida la derivación de expedientes hasta que se reactive el establecimiento.

La migración deja vacías las referencias de registros históricos, incluida SOL-2026-000002. Los cambios al catálogo no actualizan las abreviaturas de actuaciones anteriores. Los actos emitidos y sus archivos conservan la fuente histórica existente. Para verificar el circuito manual, registrar una solicitud nueva con un establecimiento activo, generar el expediente y consultar ambos después de recargar. El alta manual de expedientes permite seleccionar más de un establecimiento desde el mismo catálogo.

Verificación de PRE-01-B1.2. Pasaron 717 pruebas backend mediante el ejecutor seguro con PostgreSQL aislado y 74 pruebas frontend, typecheck, build y control de espacios de Git. Chrome verificó con datos sintéticos la selección SUNA, el envío del identificador en el alta manual y la exclusión de inactivos. Antes de aplicar la migración en `sigdst_fc03_fresh_test` se verificó un respaldo PostgreSQL. Después se compararon los datos de las 21 tablas preexistentes y las huellas de los 31 archivos disponibles, sin diferencias. El catálogo mantuvo sus 54 establecimientos y el CUEE pendiente de 033AE001.

## Validación final aprobada

El operador aprobó la importación, consulta, búsquedas, filtros, edición, desactivación y reactivación. El selector excluyó los inactivos durante la baja y volvió a ofrecerlos tras la reactivación. Se aprobaron visualmente el alta de solicitud, la generación del expediente derivado y el alta manual de un expediente con dos establecimientos.

En `sigdst_fc03_fresh_test`, PostgreSQL confirmó antes y después del reinicio del backend lo siguiente.

- 54 establecimientos activos, 45 urbanos y 9 rurales. El único CUEE pendiente corresponde a la Escuela de Artística N.º 1 (`033AE001`).
- `SOL-2026-000003` guarda el UUID de `033JI903` y la abreviatura «JI N° 903». `033-PRUEBA-B12-001/2026` heredó ambos datos.
- `033-PRUEBA-B12-002/2026` tiene exactamente dos vínculos, uno con `033PP013` (EP N° 13) y otro con `033MS005` (EES N° 5), con UUID distintos y sus respectivas abreviaturas.
- Las claves foráneas están validadas y se comprobaron cero vínculos huérfanos y cero duplicados.

DI-001 establece una base institucional nueva con carga aprobada de datos maestros. Los registros de desarrollo y validación son ejemplos descartables. El padrón fuente, el código, las migraciones, las pruebas, las plantillas y la documentación se conservan. [Documento Maestro](DOCUMENTO_MAESTRO.md#8-decisiones-pendientes)

## Reproducción de las pruebas

Instalar las dependencias declaradas de backend y frontend y configurar PostgreSQL aislado según la [guía del ejecutor seguro](SEGURIDAD_PRUEBAS_POSTGRESQL.md). Aplicar Alembic hasta `20261217_0032` en `sigdst_fc03_upgrade_test` en modo de prueba. Desde `backend`, activar `SIGD_ST_RUN_PG_INTEGRATION=1` y ejecutar `python scripts/run_tests_safe.py tests.test_catalogo_establecimientos tests.test_referencias_establecimientos tests.test_respaldo_suna`. Los casos generan sus propios datos sintéticos. Desde `frontend`, ejecutar `npm ci`, `npm test`, `npm run typecheck` y `npm run build`.

La regresión de navegador usa Playwright con Chromium o Chrome y simula las respuestas del backend. Con Vite disponible, definir `PRE01_FRONTEND_URL` con su URL y ejecutar `node tests/establecimientos.browser.cjs` desde `frontend`. Si Playwright está instalado fuera del proyecto, indicar su ruta con `PRE01_PLAYWRIGHT_MODULE`. Para usar un Chrome instalado, indicar su ejecutable con `PRE01_BROWSER_PATH`.

## Mejoras visuales diferidas

- Ordenamiento numérico natural de establecimientos dentro de cada tipo.
- Paginación del catálogo.
- Modal de consulta compacto en dos columnas.
- Reorganización de Administración mediante pestañas.
- Reducir, cuando el navegador lo permita, las sugerencias de guardar direcciones personales en formularios administrativos.
