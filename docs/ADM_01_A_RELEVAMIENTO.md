# ADM-01-A · Relevamiento y propuesta de Administración

Base revisada `06b9b9611f191f10d9fe11c337c2f3c58ac6ac39`, PR #2, rama `codex/adm-01`. La revisión Alembic del código es `20261217_0036`. Las 738 pruebas backend y 76 frontend corresponden al cierre de B4. Este relevamiento se hizo por lectura del código y de su documentación. Las distribuciones que siguen son propuestas para revisión funcional.

## Inventario y dependencias

En `main.tsx`, la pantalla Administración muestra cuatro tarjetas estáticas y monta debajo el componente institucional, el catálogo de establecimientos para Administrador y el de proveedores. Configuración institucional y UC comparten componente, estado de operación y acceso al historial. Navegar a una sección deberá conservar el estado de los flujos que ya advierten sobre cambios pendientes y evitar montar formularios de otras secciones.

| Sección | Operativo | Parcial o previsto | Ubicación y dependencias |
| --- | --- | --- | --- |
| Parámetros institucionales | Consulta y edición de denominación, código y nombre de distrito, localidad de emisión, provincia, dependencia, moneda, zona horaria y ejercicio. Cambios auditados con motivo y responsable. Administrador y Secretaría Técnica gestionan. | Historial compartido con UC y formularios apilados. La identidad de los documentos también depende de sus plantillas. | `ConfiguracionInstitucional.tsx`, `GET/PUT /expedientes/administracion/parametros`, `GET /expedientes/administracion/configuracion/historial`. `ParametrosInstitucionalesModel` y `HistorialConfiguracionModel` en `parametros_model.py`. La moneda alimenta el alta UC, el ejercicio propone valores iniciales y la zona horaria se aplica a la presentación. |
| Catálogos administrativos | Establecimientos con consulta, búsqueda, filtros, alta, edición, cambio de estado e importación CSV para Administrador. Proveedores con búsqueda, filtros, alta, edición, cambio de estado, historial e importación SICOINCE para los roles de gestión habilitados. | Autoridades decisoras y resultados de decisión provienen de listas de demostración. Carecen de mantenimiento administrativo persistente. | `EstablecimientosAdmin.tsx`, `ProveedoresAdmin.tsx`, `/catalogos/establecimientos`, `/proveedores` y respectivos endpoints de importación, estado e historial donde aplican. `EstablecimientoModel` y `ProveedorModel`. Los selectores de solicitudes y expedientes consumen establecimientos activos y el circuito contractual consume proveedores. |
| Fondos y Unidad de Contratación | Consulta del catálogo de fondos y de UC histórica o por fecha. Alta de UC con rangos y motivo y edición explícita del fin de vigencia con auditoría. | Los fondos son una enumeración de código. Solo Fondo Compensador está operativo. CUFP y Otro figuran como no operativos. Falta una administración de cuentas contables en esta pantalla. | `/catalogos/fondos-operativos`, `GET/POST /expedientes/administracion/uc`, `PATCH /expedientes/administracion/uc/{id}/vigencia`, `ConfiguracionUCModel` y rangos en `configuracion_uc_model.py`. FC consume la UC aplicable por fecha de liquidación y conserva el contexto utilizado. |
| Usuarios y plantillas | Backend de usuarios con lista, alta con rol y activación o desactivación para Administrador. La disposición FC usa una plantilla Word versionada como recurso del repositorio. | La tarjeta carece de panel de gestión. No se identificaron funciones de edición de roles en cuentas existentes ni un gestor de plantillas documentales. | `/auth/usuarios`, `/auth/usuarios/{usuario_id}/estado`, `UsuarioModel` y comando de administrador inicial. `AuthGate.tsx` se ocupa de la sesión. `disposicion_docx.py` y `storage/templates/disposicion_fc_presentacion.docx` soportan el Word FC. La consulta del acto definitivo debe seguir recuperando el Word emitido. |

Referencias del código y decisiones previas. [Pantalla Administración](../frontend/src/main.tsx) · [Configuración institucional](../frontend/src/components/expedientes/ConfiguracionInstitucional.tsx) · [Establecimientos](../frontend/src/components/EstablecimientosAdmin.tsx) · [Proveedores](../frontend/src/components/proveedores/ProveedoresAdmin.tsx) · [API de expedientes](../backend/app/api/expedientes.py) · [API de catálogos](../backend/app/api/catalogos.py) · [API de proveedores](../backend/app/api/proveedores.py) · [API de usuarios](../backend/app/api/auth.py) · [Cierre B22](B22_CIERRE_01.md) · [Cierre B4](PRE_01_B4_CIERRE.md)

## Datos de Unidad de Contratación

| Dato solicitado | Campo existente | Presentación propuesta |
| --- | --- | --- |
| Normativa | `resolucion` identifica la norma de la configuración. Cada rango también tiene `articulo`, `inciso` y `referencia_normativa`. | Etiqueta «Normativa» para el identificador de la norma, con el fundamento de cada procedimiento en su rango. Confirmar si se admitirán otros tipos normativos y si el identificador actual basta. |
| Valor de la UC | `valor_uc` y `moneda`. La pantalla obtiene la moneda de los parámetros institucionales. | Valor y moneda juntos, en un campo de ancho proporcionado. |
| Fecha desde | `fecha_inicio_vigencia` inclusive. `fecha_fin_vigencia` es opcional e inclusive. | Mostrar el intervalo completo en la consulta. |
| Organismo emisor | `organismo_emisor` obligatorio. | Campo separado de Normativa y de la denominación del Consejo Escolar. |

Los cuatro datos ya tienen representación. El alta vigente también exige rangos de procedimiento y motivo. La propuesta visual preserva ambos requisitos. [Esquema UC](../backend/app/schemas/configuracion_uc.py) · [Dominio UC](../backend/app/domain/configuracion_uc.py)

El alta y el ajuste del fin son operaciones distintas, ambas con bloqueo de la fila institucional y validación de solapamientos. El ajuste rechaza un cierre que excluya liquidaciones ya analizadas y protege referencias anteriores sin fecha individual. La selección incluye ambos extremos del intervalo y se hace por fecha de la Liquidación de Pago. Los actos emitidos conservan su propio contexto y documento definitivo. [Servicio](../backend/app/services/parametros.py) · [Consulta temporal](../backend/app/infrastructure/database/repositories/configuracion_uc_postgres_repository.py) · [Reglas de Fondo Compensador](PRE_01_B2_2_B_CONFIGURACION_INSTITUCIONAL.md)

Es viable proponer el día anterior a la nueva fecha desde como fin de la configuración inmediatamente precedente. Para convertirlo en una operación efectiva habría que confirmar el cambio y aplicar cierre, alta y auditoría en una sola transacción, bajo el bloqueo existente y las mismas verificaciones de referencias y solapamientos. Dos llamadas sucesivas desde la interfaz podrían dejar un cierre confirmado sin alta. Si hay una vigencia posterior, una discontinuidad deliberada o referencias incompatibles, corresponde presentar el conflicto y mantener el procedimiento explícito. Se propone conservar la edición manual en ADM-01-C mientras Secretaría Técnica evalúa esta opción.

## Navegación y distribución propuestas

La entrada Administración conserva la barra lateral fija de B4 y muestra cuatro tarjetas navegables. Cada tarjeta abre una sección con título, acceso «Volver a Administración» y una sola superficie de trabajo. La sección activa debería poder recuperarse al volver desde un detalle y tener una dirección identificable mediante el mecanismo de navegación adoptado. Usar enlaces o controles navegables por teclado, foco visible y control de permisos coherente con los endpoints. Ante una sección sin funciones habilitadas para el rol, mostrar su alcance sin ofrecer acciones inoperantes.

| Sección | Vista inicial | Distribución de edición o consulta |
| --- | --- | --- |
| Parámetros institucionales | Ficha institucional y ejercicio vigente, con acciones de edición e historial según rol. | Denominación y dependencia con mayor ancho. Distrito y código, localidad y provincia, moneda y zona horaria en grupos. Ejercicio y código cortos. Motivo y guardado al final del formulario. |
| Catálogos administrativos | Selector interno Establecimientos / Proveedores, según permisos. Un catálogo visible por vez. | Búsqueda, filtros y acciones en la parte superior. Tabla en todo el ancho disponible y formularios e importaciones existentes bajo demanda. Mantener acceso a confirmación y cierre en las importaciones extensas. |
| Fondos y Unidad de Contratación | Selector interno Fondos / Unidad de Contratación. Fondos con código, denominación y disponibilidad. UC con consulta por fecha y tabla de vigencias. | Norma y organismo con mayor espacio. Valor y fechas compactos. Rangos y fundamento debajo, visibles al consultar o editar la configuración. |
| Usuarios y plantillas | Selector interno Usuarios / Plantillas. Usuarios con nombre, correo, rol y estado. Plantillas con identificación, uso y versión si existe metadata verificable. | Alta de usuario y cambios de estado usando las operaciones existentes. Plantillas inicialmente de consulta, sujeto a definición de qué recursos se exponen y a qué roles. |

Verificar en Chrome al 100 % a 1920 × 1080 y 1366 × 768. Mantener escala, tipografía y anchos aprobados de B4. Usar una fila de cuatro tarjetas cuando el espacio útil lo permita y dos columnas cuando se necesite. Los campos se reagrupan según el ancho disponible. Tablas y formularios deben conservar acciones accesibles con nombres largos, formularios con varias filas y la navegación lateral fija.

## Decisiones y ejecución por bloques

| Bloque | Intervención propuesta y condición de aceptación |
| --- | --- |
| ADM-01-A | Revisión de inventario, agrupación, navegación y decisiones pendientes. Aprobación funcional antes de iniciar B. |
| ADM-01-B | Implementar navegación y separar el panel de parámetros del de UC reutilizando formularios y catálogos. Verificar acceso por rol, guardado con motivo, filtros, importaciones existentes y retorno a la sección correcta. Secretaría Técnica debe definir si autoridades y resultados requieren un maestro definitivo o se difieren. |
| ADM-01-C | Organizar consulta de fondos y gestión de UC con los cuatro datos identificados y los rangos existentes. Confirmar si las cuentas contables serán referencia informativa o se administrarán, sus datos mínimos y su relación con cada fondo. Cualquier cambio de vigencias depende de aprobación explícita y pruebas de intervalos, referencias históricas y atomicidad. Preservar la identidad de las liquidaciones y los documentos emitidos. |
| ADM-01-D | Incorporar las operaciones de usuarios que ya admite la API. Definir visibilidad de plantillas, metadata y responsables. La edición de roles de usuarios existentes, la administración de permisos y el reemplazo de plantillas requieren un alcance aprobado. |
| ADM-01-E | Validar navegación, roles, estados vacíos, guardado y regreso contextual, además de las regresiones dirigidas de catálogos, UC y Word. Revisar visualmente las dos resoluciones. Consolidar e integrar previa autorización. |

DI-001 sigue vigente. N-01 permanece abierta e independiente. Los avisos de `lucide-react` y la ausencia de checks remotos en GitHub se conservan como pendientes informados en el cierre anterior.
