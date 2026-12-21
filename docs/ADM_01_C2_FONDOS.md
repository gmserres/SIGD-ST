# ADM-01-C2 · Administración de Fondos

## Cierre técnico y funcional

Secretaría Técnica otorgó conformidad funcional definitiva a DF-ADM-03, DF-ADM-04, DF-ADM-05 y DF-ADM-06. La revisión manual confirmó los cuatro fondos en su orden y con las denominaciones aprobadas, FC como único circuito implementado, y la ausencia de OTRO, operaciones de edición y datos contables en el catálogo. También confirmó el aprovechamiento del ancho y la coherencia con Administración.

| Código | Fondo | Circuito en SIGD-ST |
| --- | --- | --- |
| FC | Fondo Compensador | Implementado |
| CUFP | Cuenta Única de Fondos Presupuestarios | Pendiente de implementación |
| SAE | Servicio Alimentario Escolar | Pendiente de implementación |
| FP | Fondos Propios | Pendiente de implementación |

La nueva consulta autenticada `GET /catalogos/fondos-institucionales` alimenta la tabla. `FC` es el código de presentación institucional. Los flujos existentes conservan `FONDO_COMPENSADOR` como identificador técnico. `OTRO` sigue disponible como clasificación genérica interna en decisiones y conserva sus referencias, pero queda fuera del catálogo institucional. Su etiqueta y su descripción existente se mantienen en el circuito de decisiones.

El diagnóstico, la incorporación de un análisis nuevo y la identificación definitiva de una Liquidación de Pago comprueban que tanto el tipo de trámite como el fondo resuelto correspondan a Fondo Compensador. La misma identificación definitiva se usa en la regularización manual. Se conservan el índice y el bloqueo de identidad por distrito, fondo y número canónico, así como la consulta de registros históricos. «Implementado» expresa disponibilidad del circuito y el uso institucional sigue pendiente de autorización.

Antes de habilitar otro circuito, queda pendiente confirmar si SICOINCE utiliza series paralelas de numeración para un mismo distrito, fondo y ejercicio. No se incorporaron cuentas contables ni operaciones de mantenimiento del catálogo. La revisión Alembic permanece en `20261217_0037`.

### Verificación de la implementación

- Chrome autenticado, al 100 % en 1920 × 1080 y 1366 × 768, mostró los cuatro fondos en orden y con las denominaciones aprobadas, sin OTRO ni acciones de modificación. También pasó la comprobación de UC sobre el entorno aislado y la regresión de Administración con API simulada para cuatro roles.
- Pasaron 76 pruebas frontend, typecheck y build. El build conserva los avisos conocidos de `lucide-react`.
- Pasaron 742 pruebas backend mediante el ejecutor seguro con PostgreSQL aislado. Se comprobó el rechazo de nuevas liquidaciones bajo CUFP, SAE, FP y OTRO, la unicidad concurrente de FC entre expedientes y la separación por distrito y fondo del índice con una referencia histórica sintética. Pasó `git diff --check`.
- El ajuste residual aplica a las cuatro secciones. Se trasladó al contenedor el margen superior del botón que desplazaba su centro respecto del título, conservando el espacio exterior y la separación horizontal. La regresión de Chrome compara los centros verticales de los cuatro encabezados a 1920 × 1080 y 1366 × 768 al 100 %. Las capturas de cierre se guardan en la carpeta de visualizaciones `ADM-01-C2-cierre`.
- El entorno aislado queda disponible en `http://127.0.0.1:5178`. La publicación y la integración quedan reservadas para ADM-01-E.

### Continuidad del plan

El plan original de ADM-01-A agrupaba Fondos y UC en ADM-01-C. La planificación posterior de ADM-01-C1 distinguió C1 para UC, C2 para Fondos y C3 para validación integrada. La evidencia disponible cubre el alcance de C3 como comprobación: navegación entre ambas pestañas, consulta autenticada, regresión de UC y auditoría, rechazo de circuitos pendientes y regresión de Fondo Compensador. Se propone dar por satisfecha esa instancia reutilizando la evidencia, sujeta a confirmación de Secretaría Técnica.

ADM-01-D preveía exponer las operaciones de usuarios ya soportadas por la API y definir la consulta de plantillas, su visibilidad, metadatos y responsables. La edición de roles existentes, la administración de permisos y el reemplazo de plantillas requerían definición funcional propia. ADM-01-D queda pendiente de instrucción.

## Relevamiento previo a la aprobación

Base revisada `29b922e070caa0afec6820742bfb0589d9573c00`, rama `codex/adm-01`, revisión Alembic del código `20261217_0037`. Relevamiento de código y documentación, con observación autenticada de la interfaz aislada. DF-ADM-03 limita el alcance a la identificación documental de fondos. La contabilidad, el presupuesto y las cuentas permanecen en SICOINCE.

## Estado actual e inventario

| Elemento | Implementación actual | Referencia |
| --- | --- | --- |
| Catálogo | Constante de código con `codigo`, `denominacion` y `operativo`. Los tres campos están presentes en todas las entradas. Carece de UUID, tabla de fondos, campos opcionales o vigencias de catálogo. | [API de catálogos](../backend/app/api/catalogos.py) |
| Entradas | `FONDO_COMPENSADOR` operativo. `CUFP` y `OTRO` no operativos. `OTRO` es una clasificación administrativa genérica y la decisión exige especificar el fondo cuando se usa. SAE y Fondos Propios carecen de entradas propias; SAE aparece como opción de trámite no disponible en el alta manual. | [Esquema de decisión](../backend/app/schemas/decision_administrativa.py) · [Frontend](../frontend/src/main.tsx) |
| Consulta, permisos y auditoría | Dos endpoints protegidos por autenticación. `/catalogos/fondos-intervinientes` devuelve códigos y `/catalogos/fondos-operativos` devuelve las tres entradas con su disponibilidad. El catálogo carece de endpoints de alta, edición y cambio de estado, y de auditoría de modificaciones propias. | [Registro de routers](../backend/app/main.py) · [API de catálogos](../backend/app/api/catalogos.py) |
| Decisión y expediente | La decisión guarda `fondo_interviniente` opcional, con códigos restringidos por el esquema, y un dato auxiliar para `OTRO`. El expediente guarda `tipo_tramite` obligatorio y puede vincularse a una decisión. El alta manual operativa es FC. El tipo de trámite funciona como respaldo de la identidad del fondo para los casos sin decisión. | [Decisión](../backend/app/infrastructure/database/models/decision_administrativa_model.py) · [Expediente](../backend/app/infrastructure/database/models/expediente_model.py) |
| Contratación | La identificación de fondo se deriva del expediente por su FK obligatoria. No hay campo de fondo propio en la contratación. El alta contractual verifica el tipo de trámite FC. | [Modelo](../backend/app/infrastructure/database/models/contratacion_model.py) · [Servicio](../backend/app/services/contrataciones.py) |
| Liquidación de Pago | La identificación vigente guarda el distrito, el código del fondo y el número canónico. El código se toma de la decisión asociada si está informado y, en su ausencia, del tipo de trámite. Se conserva el identificador original y la referencia de sustitución cuando corresponde. Los registros anteriores a la incorporación de la identidad pueden conservar esos campos vacíos. | [Documento](../backend/app/infrastructure/database/models/documento_model.py) · [Migración 0035](../backend/migrations/versions/20261217_0035_identidad_liquidacion_pago.py) |
| Disposición | El acto emitido guarda `fondo_interviniente` obligatorio y conserva sus vínculos con expediente, documento y contratación según corresponda. El circuito y la producción documental aprobados son de FC. | [Modelo](../backend/app/infrastructure/database/models/disposicion_model.py) · [Servicio de emisión](../backend/app/services/emision_disposicion.py) |
| Cuentas contables | El relevamiento no encontró campos, relaciones ni controles de cuentas contables en estos modelos o en el catálogo. El CBU que puede aparecer en el detalle de pago proviene del documento y constituye información documental. La OP ministerial conserva un significado distinto del identificador distrital. | [Datos de la disposición](../backend/app/services/disposiciones.py) · [Configuración y liquidaciones](PRE_01_B2_2_B_CONFIGURACION_INSTITUCIONAL.md) |

## Interfaz observada

En Administración → Fondos y Unidad de Contratación → Fondos, Chrome mostró una lista de consulta con Fondo Compensador operativo y CUFP y Otro no operativos. La vista carece de formularios y acciones de gestión. Captura real a 1920 × 1080 al 100 %, obtenida en el entorno aislado. [Captura de la interfaz actual](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-C2-fondos-actual.png) · [Componente](../frontend/src/components/Administracion.tsx)

## Unicidad y riesgos

La clave vigente ya funciona sin número de cuenta. PostgreSQL impone un índice único parcial sobre distrito, fondo y número canónico para liquidaciones vigentes. El número canónico contiene el ejercicio y el correlativo. El servicio resuelve la clave transversalmente y serializa las operaciones sobre la identidad. Esto permite el mismo número en dos fondos distintos y bloquea su duplicación dentro del mismo distrito y fondo.

- La equivalencia funcional presupone una sola serie de liquidaciones por distrito, fondo y ejercicio. Si SICOINCE usa series paralelas para un mismo fondo, Secretaría Técnica deberá definir una identificación documental adicional antes de habilitar ese circuito.
- `OTRO` agrupa fondos distintos bajo un mismo código. Si en el futuro se habilitaran liquidaciones para esta clasificación sin desagregarla, números legítimamente distintos podrían colisionar. Conviene mantenerla como clasificación genérica y reservar códigos inequívocos para fondos con circuito.
- El atributo `operativo` expresa disponibilidad del circuito en el código. Si se confunde con el estado de un registro maestro, una acción administrativa podría aparentar habilitar formularios o reglas que todavía no existen. Los códigos también aparecen en el esquema de decisiones, el alta manual y las condiciones específicas de contratación, validación, disposición y Mesa de Control.
- Cambiar el código de un fondo o derivarlo de una denominación editable podría romper agrupaciones o identidad histórica. El código usado por actuaciones identificadas debe permanecer estable.

## Propuesta mínima y decisiones pendientes

Conservar una vista de consulta dentro de la pestaña Fondos. Mostrar **Código**, **Fondo** y **Circuito en SIGD-ST**, con denominaciones como «Disponible» y «Pendiente de implementación». Mantener Fondo Compensador como circuito disponible. Preservar `CUFP` y `OTRO` con su alcance actual. La vista puede aclarar en una sola frase que el catálogo identifica el fondo de las actuaciones.

La opción de menor alcance reutiliza la constante y los endpoints existentes. Las altas, bajas y modificaciones de un maestro persistente requieren una necesidad institucional definida. Si se aprueban posteriormente, conviene separar **estado del catálogo** de **disponibilidad del circuito**, mantener códigos estables, conservar referencias históricas y definir permisos y auditoría antes de habilitar cambios. Esta propuesta prescinde de campos de cuenta, vínculos contables y cambios de esquema.

Secretaría Técnica debe confirmar el listado institucional inicial, los códigos y las denominaciones de SAE y Fondos Propios, si corresponderá mostrarlos desde esta etapa y si se necesita edición por operador. También debe confirmar la equivalencia entre fondo y serie de liquidaciones para los circuitos futuros. Los circuitos de CUFP, SAE y Fondos Propios requieren sus propias reglas y validación.

## Implementación propuesta y aceptación

1. Acordar catálogo, columnas y etiquetas. Adaptar únicamente la presentación de la sección Fondos y reutilizar el endpoint protegido. Mantener la lógica de UC y las reglas de selección y disponibilidad existentes.
2. Verificar con roles autenticados la consulta, la separación visual entre identificación y circuito y que las opciones sin circuito carezcan de acciones habilitantes. Verificar que el acceso sin sesión permanezca denegado.
3. Usar regresiones dirigidas de Fondo Compensador y de identidad de liquidaciones. Exigir rechazo transversal del duplicado dentro del mismo fondo, aceptación del mismo número en otro fondo en la prueba de identidad, conservación de históricos y sustitución tras invalidación. Confirmar que aprobar una entrada de catálogo carezca de efecto sobre el circuito documental.
4. Revisar Chrome a 1920 × 1080 y 1366 × 768. Comprobar navegación entre Fondos y UC, legibilidad de códigos y denominaciones largas y ausencia de controles contables.

DI-001 sigue vigente. N-01 y el uso institucional quedan fuera de este relevamiento. La implementación permanece pendiente de instrucción de Secretaría Técnica.
