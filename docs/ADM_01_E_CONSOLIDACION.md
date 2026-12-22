# ADM-01-E · Consolidación integral de Administración

## Resultado y alcance

E1 y E2 se verificaron sobre `4d41097a10703c41a6695668a17fe0a3173d1fcc`, rama `codex/adm-01`. El 22/12/2026 Secretaría Técnica aprobó la evidencia y autorizó E3 con los controles de integración definidos. El cierre técnico de Administración queda sujeto a verificar el árbol integrado. Se conserva DI-001 y N-01 sigue abierta.

## Trazabilidad de decisiones

| Decisión | Implementación | Evidencia | Estado |
| --- | --- | --- | --- |
| DF-ADM-01 | Vista previa y cierre automático de UC con confirmación, revalidación, auditoría y transacción única. Exclusión PostgreSQL de vigencias solapadas. | C1 V01–V08 y regresión `test_nuevo_valor_uc_postgres`, con concurrencia, rollback, liquidación afectada e historial. | Aprobada y verificada. |
| DF-ADM-02 | Cambio monetario independiente. Conservación de rangos en UC, procedimientos y fundamentos mediante copia interna. Primer valor sin rangos. | C1, prueba PostgreSQL que compara límites y referencias; E2 comprobó el bloqueo contractual sin rangos. | Aprobada y verificada. Administración normativa diferida a N-01. |
| DF-ADM-03 | Fondos como identificación administrativa. Unicidad por distrito, fondo y número canónico, sin cuenta contable. | C2, `test_identidad_liquidacion_pago` y E2. | Aprobada y verificada. |
| DF-ADM-04 | El catálogo identifica FC, Fondo Compensador; CUFP, Cuenta Única de Fondos Presupuestarios; SAE, Servicio Alimentario Escolar; y FP, Fondos Propios. | Constante institucional y endpoint de consulta, conformidad C2 y consulta autenticada E2. | Aprobada y verificada. |
| DF-ADM-05 | El catálogo impide el alta, la modificación, la activación y la desactivación manual de fondos desde Administración. | Endpoint GET y tabla sin acciones de escritura en C2 y E2. | Aprobada y verificada. |
| DF-ADM-06 | OTRO se conserva como clasificación interna y queda excluido del catálogo institucional y de la identificación de nuevas liquidaciones. | Catálogos separados y comprobación de circuito FC en Contrataciones; `test_integridad_contractual_fc` y regresión de identidad. | Aprobada y verificada. |
| DF-ADM-07 | Alta y modificación de datos identificatorios con UUID estable. | D1 manual y `test_administracion_usuarios_postgres` vía API. | Aprobada y verificada. |
| DF-ADM-08 | Roles predefinidos, modificación controlada y revocación de sesiones. | D1 manual, API en PostgreSQL y regresión de permisos en navegador. | Aprobada y verificada. |
| DF-ADM-09 | Habilitación y deshabilitación, revocación y preservación de la cuenta. | D1 manual, API y regresión de autenticación. | Aprobada y verificada. |
| DF-ADM-10 | Protección del último administrador habilitado ante baja o cambio de rol. | D1 y prueba concurrente PostgreSQL. | Aprobada y verificada. |
| DF-ADM-11 | Restablecimiento, cambio obligatorio y recuperación excepcional por consola. | D1 manual, recuperación complementaria auditada, pruebas API y primer ingreso E2. | Aprobada y verificada. |
| DF-ADM-12 | Auditoría de gestión de usuarios con actor, afectado, fecha y snapshots sin secretos. | D1 y `test_administracion_usuarios_postgres`. | Aprobada y verificada. |
| DF-ADM-13 | Catálogo de plantillas de solo consulta para Administrador y Secretaría Técnica. | D2 V01–V04 y OBS-01, `test_catalogo_plantillas_documentales` y E2. | Aprobada y verificada. |
| DF-ADM-14 | Identificación, tipo, circuito, versión disponible, formato y estado de los recursos activos. | D2 y prueba de correspondencia con el motor. | Aprobada y verificada. El Word carece de versión funcional registrada. |
| DF-ADM-15 | Descarga de fuentes y reemplazo de plantillas diferidos. | D2 y pruebas de ausencia de rutas y acciones de modificación. | Alcance aprobado y verificado. |
| DF-ADM-16 | Descargas históricas recuperan el Word persistido, con independencia del catálogo activo. | D2, `test_archivos_protegidos` y comparación byte a byte después de archivar en E2. | Aprobada y verificada. |
| DF-ADM-17 | Secretaría Técnica identificada como responsable funcional de plantillas. | D2 y consulta auténtica del catálogo en E2. | Aprobada y verificada. |

El 22/12/2026 se recuperó la formulación individual de DF-ADM-04, DF-ADM-05 y DF-ADM-06. El contraste con la API de catálogos, la tabla de Administración y el servicio de Contrataciones confirmó las decisiones previamente aprobadas. La actualización fue documental. [UC](ADM_01_C1_UNIDAD_CONTRATACION.md) · [Fondos y cierre C3](ADM_01_C2_FONDOS.md) · [Usuarios](ADM_01_D1_USUARIOS.md) · [Plantillas](ADM_01_D2_PLANTILLAS.md)

## E1 · Regresión del estado consolidado

Se extrajo el árbol versionado de HEAD mediante `git archive` a una carpeta temporal independiente. Se instalaron las dependencias en un entorno Python nuevo con `requirements-test.txt` y en frontend con `npm ci`. PostgreSQL de regresión se inicializó en un clúster exclusivo de loopback, puerto 55452. Se ejecutó la cadena completa de Alembic hasta `20261217_0038` en `sigdst_fc03_upgrade_test` y el ejecutor seguro con integraciones PostgreSQL habilitadas.

| Control | Resultado |
| --- | --- |
| Backend completo | 747 aprobadas. Incluye vigencias y referencias anteriores, identidad FC, último administrador concurrente, revocación, cambio de clave, recuperación, permisos, auditoría y regresiones del Word. |
| Frontend completo | 76 aprobadas. Typecheck y build correctos. Se mantienen los avisos de `lucide-react`. |
| Integración de Administración | Parámetros, maestros, fondos, UC, usuarios y plantillas comprobados en la base limpia. Se conservaron los controles específicos de cada sección. |
| Git | `git diff --check` del comparativo aprobado y controles del árbol de trabajo sin observaciones de espacios. |

La evidencia visual previa de C1, C2, D1 y D2 se conserva en sus informes. Para E1 se efectuó una comprobación de navegación integrada, además de la regresión de Administración por los cuatro roles. Las conformidades manuales previas se reutilizaron.

## E2 · Instalación limpia y circuito representativo FC

`sigdst_adm01e_validation` partió con cero tablas en `public`. Alembic aplicó la cadena completa hasta `20261217_0038`. La instalación arrancó desde el código y los recursos versionados.

| Tipo de dato | Comprobación |
| --- | --- |
| Estructural | Esquema, índices y restricciones mediante Alembic. Parámetros iniciales con distrito 033, ARS y zona argentina. Catálogo de fondos desde código, con FC como único circuito operativo. Catálogo de plantillas obtenido de los recursos activos versionados. |
| Maestros | Establecimientos y proveedores partieron vacíos. Su futura carga institucional requiere padrones aprobados y gestión de usuarios. |
| Configuración humana | Administrador inicial creado por el comando existente. Se comprobó con una cuenta técnica sintética independiente el ingreso con clave temporal, rechazo de funciones protegidas, cambio obligatorio y nuevo ingreso. La UC partió vacía y el primer valor se registró por previsualización y confirmación. |
| Datos de prueba | Establecimiento, proveedor, solicitud, decisión, expediente, PDFs y rango de prueba incorporados después de comprobar el estado inicial. La configuración normativa usada en el control positivo es exclusivamente sintética. |

El primer valor monetario se registró sin rangos y se comprobó que el análisis contractual de la Liquidación de Pago se rechaza por falta de rango. Después se insertó solamente en la base aislada un rango sintético explícito compatible con el escenario positivo de Factura Conformada. La preparación reutilizó el generador de PDF y el armado de fixtures de `backend/tests/preparar_b22_cons03.py`, con un ejecutor temporal adaptado a las rutas actuales de UC y autenticación. Los datos generados y el ejecutor quedaron fuera del árbol versionado. N-01 mantiene pendiente la validación institucional de normativa, procedimientos y fundamentos.

El expediente de prueba `033-PRUEBA-V04-21/2026`, Liquidación `2026-990221` y Disposición `990221/2026` completó control documental y de proveedor, análisis, borrador, emisión, formalización, cierre y archivo. La recuperación posterior devolvió un Word idéntico byte a byte al descargado al emitir, de **60.671 bytes**. Se consultó el historial del expediente archivado.

## Preparación de E3 y pendientes

- Tras `git fetch origin`, la base común y `origin/main` coincidían en `06b9b9611f191f10d9fe11c337c2f3c58ac6ac39`. Divergencia **0 detrás, 5 delante**. Los commits son `9f1dbd6` (A/B), `29b922e` (C1), `afeb92b` (C2), `248ade5` (D1) y `4d41097` (D2).
- El comparativo revisado abarca 56 archivos de interfaz, API, dominio, persistencia, pruebas, migraciones y documentación. La simulación `git merge-tree --write-tree origin/main HEAD` concluyó sin conflictos. El árbol resultante, `c6b28ae4f5df2bb21782031b60886d7dce112d0b`, coincide con HEAD. Las ramas principal y remota conservaron sus referencias.
- El tramo Alembic incorpora `20261217_0037` y `20261217_0038` consecutivas. El recorrido desde cero pasó. En una base existente con solapamientos, 0037 rechazaría aplicar su restricción. DI-001 prevé una base institucional nueva.
- En los 56 archivos se revisaron las rutas y las líneas añadidas para detectar credenciales, tokens reales, contraseñas temporales, respaldos y artefactos. No se detectaron dichos elementos. Los 16 archivos locales sin seguimiento, incluidas copias de SUNA y artefactos bajo `output/`, quedaron fuera del comparativo.

| Prioridad | Pendiente |
| --- | --- |
| Control de E3 | Publicación e integración autorizadas el 22/12/2026. Revalidar los SHA remotos y comprobar la correspondencia con el árbol aprobado antes y después de integrar. |
| Bloqueante para uso institucional | N-01 y autorización de uso. Carga aprobada de maestros, usuarios y parámetros institucionales. |
| Previo a habilitar otros circuitos | Confirmar posibles series paralelas de SICOINCE por distrito, fondo y ejercicio. |
| Seguimiento técnico | Avisos de `lucide-react`, disponibilidad de checks remotos y mejora transversal de presentación de auditoría. La comprobación de dependencias reproduce las versiones de la instalación realizada; las dependencias transitivas de Python dependen de la resolución del instalador. |

La instalación aislada está disponible en `http://127.0.0.1:5180`, API en loopback 8018. Cuenta manual `adm01e@example.invalid`. La contraseña inicial aleatoria se entregó mediante un archivo local restringido, fuera del repositorio. El primer ingreso exige sustituirla y volver a autenticarse.
