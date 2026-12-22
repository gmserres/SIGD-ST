# ADM-01-D · Relevamiento de Usuarios y Plantillas

## Decisiones aprobadas

La regresión consolidada y la instalación limpia de Administración quedaron aprobadas. Secretaría Técnica autorizó E3 el 22/12/2026 sujeto a los controles de integración. [Consolidación de Administración](ADM_01_E_CONSOLIDACION.md)

ADM-01-D2 quedó cerrada el 22/12/2026 con conformidad funcional y visual a DF-ADM-13 a DF-ADM-17, V01 a V04 y OBS-01. Secretaría Técnica confirmó acceso para Administrador y Secretaría Técnica. La integración queda pendiente de ADM-01-E. [Cierre de Plantillas](ADM_01_D2_PLANTILLAS.md)

| Decisión | Alcance | Etapa |
| --- | --- | --- |
| DF-ADM-07 | Alta y modificación de usuarios con identidad estable. | D1 |
| DF-ADM-08 | Asignación y modificación controlada de roles predefinidos. | D1 |
| DF-ADM-09 | Habilitación y deshabilitación sin eliminación física. | D1 |
| DF-ADM-10 | Protección transaccional del último administrador. | D1 |
| DF-ADM-11 | Restablecimiento seguro y recuperación excepcional. | D1 |
| DF-ADM-12 | Auditoría de operaciones administrativas. | D1 |
| DF-ADM-13 | Catálogo de plantillas de solo consulta. | D2 pendiente |
| DF-ADM-14 | Identificación y metadatos de plantillas. | D2 pendiente |
| DF-ADM-15 | Descarga de fuentes y reemplazo diferidos. | D2 pendiente |
| DF-ADM-16 | Inmutabilidad de documentos emitidos. | D2 pendiente |
| DF-ADM-17 | Secretaría Técnica como responsable funcional de plantillas. | D2 pendiente |

Secretaría Técnica cerró ADM-01-D1 con ocho pruebas manuales, la conformidad visual definitiva del 22/12/2026 y la evidencia adicional de recuperación excepcional en el entorno aislado. D2 queda pendiente de instrucción. La descripción de brechas siguiente corresponde al relevamiento previo. [Cierre de Usuarios](ADM_01_D1_USUARIOS.md)

## Relevamiento previo

Base revisada `afeb92ba7d105ba15c6d0ece6832d9305903bcf5` en `codex/adm-01`. Alembic `20261217_0037`. Las 742 pruebas backend y 76 frontend corresponden a la línea base de cierre de C2. ADM-01-C3 quedó cerrada por conformidad de Secretaría Técnica con la evidencia de C1 y C2. Este informe se basa en lectura del repositorio y observación del entorno aislado.

## ADM-01-D1 · Usuarios

| Aspecto | Implementación comprobada |
| --- | --- |
| Modelo y campos | `usuarios` guarda UUID estable, nombre, correo único, rol, hash de contraseña, estado activo y fechas de creación y actualización. Los campos persistidos son obligatorios. El alta requiere nombre, correo, contraseña y un rol predefinido. UUID, fechas y estado inicial activo los asigna el servidor. La respuesta incluye fecha de creación y excluye el hash. |
| Validación | El correo se recorta, pasa a minúsculas y se rechaza si está vacío o carece de arroba. PostgreSQL impone unicidad. El nombre tiene restricciones de longitud y se recorta. La contraseña inicial admite entre 12 y 1024 caracteres. |
| Autenticación | Correo y contraseña local. El servidor verifica el hash, crea una sesión Bearer con vencimiento de ocho horas y conserva la huella del token. La interfaz usa `sessionStorage`, consulta `/auth/me` y limpia la sesión al recibir HTTP 401. Cerrar sesión revoca el token. |
| Roles | Administrador, Secretario Técnico, Operador y Consulta. La API de usuarios exige Administrador. Administrador y Secretaría Técnica superan el control general de operación y comparten permisos contractuales específicos. Operador consulta y ejecuta escrituras fuera de las rutas reservadas, sujeto a controles adicionales del endpoint. Consulta tiene acceso de lectura sujeto a dependencias específicas. |
| Operaciones de usuario | `GET /auth/usuarios` lista cuentas activas e inactivas por nombre. `POST /auth/usuarios` crea una cuenta con rol predefinido. `PATCH /auth/usuarios/{id}/estado` habilita o deshabilita. Existe un comando de inicialización para crear el primer administrador. No se encontraron endpoints de modificación de nombre, correo o rol, eliminación, cambio de contraseña ni restablecimiento. |
| Último administrador | El endpoint impide deshabilitar la cuenta propia. El servicio de cambio de estado carece de una comprobación transaccional de último administrador activo. Esa diferencia importa si dos administradores intentan deshabilitarse entre sí concurrentemente o si otro punto de entrada cambia estados. |
| Baja y sesiones | La deshabilitación revoca las sesiones abiertas en la misma transacción del cambio de estado. Cada consulta de sesión verifica el estado activo, el vencimiento y la revocación. Reactivar al usuario permite un nuevo inicio de sesión, mientras las sesiones revocadas conservan su estado. |
| Auditoría y responsables históricos | La cuenta conserva UUID y timestamps. El alta y el cambio de estado carecen de un registro propio de responsable, motivo y valores previos. Actuaciones de otros circuitos conservan identificadores y, según el modelo, snapshots de identificación. Borradores y auditoría de configuración tienen referencias restrictivas al usuario. La auditoría de UC resuelve el nombre actual a partir del UUID y conserva ese identificador como respaldo. Deshabilitar una cuenta conserva su fila y sus referencias. |
| Interfaz | El formulario de acceso y la gestión de la sesión están operativos. En Administración, la tarjeta «Usuarios y plantillas» abre una vista informativa sin listado, formulario ni acciones de gestión. |

Referencias. [Modelo](../backend/app/infrastructure/database/models/usuario_model.py) · [API](../backend/app/api/auth.py) · [Esquemas](../backend/app/schemas/auth.py) · [Servicio](../backend/app/services/auth.py) · [Permisos](../backend/app/core/security.py) · [Inicialización](../backend/app/commands/crear_administrador_inicial.py) · [Sesión frontend](../frontend/src/api/auth.ts)

### Propuesta mínima y decisiones pendientes

La API permite exponer listado, alta con rol predefinido y cambio de estado, todos exclusivos del Administrador. La búsqueda por nombre o correo y el filtro por estado pueden operar sobre el listado existente. Para habilitar cambios de estado en uso institucional, se propone primero proteger transaccionalmente al último administrador y registrar actor, fecha, motivo y transición. El alta también debe quedar trazada, excluyendo la contraseña del historial. Se propone conservar las cuentas inactivas y los UUID.

Secretaría Técnica debe definir quién provee la contraseña inicial y cómo se entrega, si se requiere cambio obligatorio al primer acceso, quién puede restablecerla, y qué cambios de perfil o rol se habilitarán. La recuperación de acceso y un protocolo para la cuenta inicial son requisitos operativos del piloto. La autogestión, integración con un proveedor de identidad y edición de políticas de roles quedan fuera de la propuesta mínima mientras carezcan de una necesidad definida.

## ADM-01-D2 · Plantillas

| Recurso | Uso y versionado actuales |
| --- | --- |
| `storage/templates/disposicion_fc_v2026.md` | Plantilla textual operativa de disposición FC. El servicio la carga desde una ruta fija y anuncia «Disposición FC 2026.2». El fondo y tipo se deducen por el flujo y por el archivo. La etiqueta de versión está en el código, y Git conserva las revisiones del recurso. |
| `storage/templates/disposicion_fc_presentacion.docx` | Modelo Word activo para disposición FC. El servicio lo abre desde una ruta fija y construye sobre su estructura. Carece de versión administrativa separada o de una API de plantillas. |
| `storage/templates/DISPOSICION_OFICIAL_FC_2026_BASE.docx` | Recurso versionado de referencia del diseño oficial. El generador apunta al modelo de presentación. Mantener el archivo base en el inventario técnico como referencia y separar su condición de la plantilla activa. |
| Manual Word | `docs/manuales/Manual_Basico_Usuario_SIGD-ST_Edicion_1.0.docx` es documentación de usuario. Queda fuera del inventario operativo de plantillas. |

La plantilla Markdown usa número y fecha de disposición, expediente, ID SUNA, establecimientos, lugar y distrito, proveedor y CUIT, importe numérico y en letras, Liquidación de Pago, referencias a comprobantes, tablas de facturas y detalle, concepto, UC, norma y procedimiento, fondo, ejercicio y artículo normativo. El motor identifica las variables utilizadas y las faltantes. El Word incorpora estructura y estilos institucionales, y valida inconsistencias de comprobantes al preparar el documento.

El sistema genera, consulta y descarga documentos asociados a expedientes mediante las operaciones existentes. La descarga de un Word emitido recupera el archivo persistido. Falta un catálogo administrativo de plantillas, metadata por fondo y tipo, historial de activaciones, permisos específicos de gestión y API de consulta o descarga de recursos fuente. Los eventos de aplicación de plantilla son actuaciones del expediente. El historial Git registra cambios de archivos.

El borrador persistido conserva el texto, la versión y una huella del origen que incorpora la plantilla textual. El circuito compara el origen actual y puede presentar el borrador como desactualizado. El modelo Word interviene al generar el documento, por lo que una actualización de ese recurso puede afectar futuras exportaciones o emisiones. Todo reemplazo futuro deberá conservar el archivo y el texto del acto ya emitido o formalizado, junto con sus referencias. Debe verificarse la vigencia del borrador y el efecto sobre el Word antes de autorizar una nueva versión.

Referencias. [Plantilla textual](../storage/templates/disposicion_fc_v2026.md) · [Motor textual](../backend/app/services/template_engine.py) · [Disposiciones](../backend/app/services/disposiciones.py) · [Generación Word](../backend/app/services/disposicion_docx.py) · [Emisión](../backend/app/services/emision_disposicion.py) · [API documental](../backend/app/api/expedientes.py)

### Propuesta mínima y decisiones pendientes

Iniciar con una ficha de consulta que identifique fondo, tipo documental, recurso activo y versión disponible. Secretaría Técnica debe decidir qué roles pueden consultar o descargar los recursos fuente y qué formato corresponde distribuir. Si se aprueba la descarga, servir exclusivamente los recursos listados en un inventario controlado.

Un reemplazo posterior requiere validar formato y estructura, variables obligatorias, secciones y estilos, compatibilidad con el render y el diseño Word aprobado. Debe contar con vista previa sintética, autorización, versión identificable, fecha de vigencia, actor, motivo y trazabilidad de activación. La implementación deberá evitar sobrescribir archivos emitidos y definir la respuesta para borradores abiertos. Falta definir si se necesita carga desde la interfaz o si el despliegue versionado satisface la operación institucional.

## Pruebas de aceptación propuestas

1. **Usuarios.** Verificar listado, alta con roles predefinidos, normalización y duplicado de correo, permisos por rol, rechazo de autobaja y protección concurrente del último administrador. Comprobar revocación de sesiones al deshabilitar, preservación del UUID y trazabilidad sin exposición de credenciales. Si se aprueba el restablecimiento, comprobar invalidación de sesiones previas y acceso con la nueva credencial.
2. **Plantillas.** Comprobar identificación de la plantilla activa por fondo y tipo, acceso por rol y descarga controlada si se aprueba. Ante una futura activación, verificar compatibilidad de variables y Word, rollback ante rechazo, tratamiento de borradores previos y conservación del mismo documento emitido tras formalización y archivo.
3. **Interfaz.** Verificar Chrome al 100 % a 1920 × 1080 y 1366 × 768, con nombres extensos, estados vacíos y retorno a Administración. Exponer solo operaciones autorizadas y efectivamente disponibles.

## Capturas y estado

La interfaz existente reúne Usuarios y Plantillas en una misma sección informativa. Las capturas se obtuvieron con una sesión sintética en el entorno aislado. [Tarjeta de acceso](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-D-acceso-1920x1080.png) · [Sección a 1920 × 1080](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-D-seccion-1920x1080.png) · [Sección a 1366 × 768](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-D-seccion-1366x768.png)

ADM-01-D queda a la espera de definición funcional. DI-001 permanece vigente y N-01 sigue abierta.
