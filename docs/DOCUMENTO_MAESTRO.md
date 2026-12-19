# Documento Maestro SIGD-ST

## 1. Propósito

Este documento establece la referencia funcional principal del Sistema
Inteligente de Gestión Documental para la Secretaría Técnica (SIGD-ST).

Su finalidad es ordenar la documentación vigente y evitar que el código, los
documentos históricos de sprint o las decisiones técnicas implícitas sean
interpretados como reglas de negocio no aprobadas.

## 2. Propósito del sistema

SIGD-ST administra intervenciones administrativas de la Secretaría Técnica
desde su ingreso hasta su resolución y archivo, conservando la trazabilidad de
las actuaciones y decisiones adoptadas.

## 3. Modelo de dominio vigente

El modelo funcional objetivo es el definido en
`docs/MODELO_DOMINIO_v2.md`.

La entidad raíz del dominio es la **Solicitud de Intervención**.

El flujo general documentado es:

```text
Solicitud de Intervención
→ Decisión sobre la Intervención
→ Fondo Interviniente
→ Expediente
→ Documentos
→ Validación
→ Disposición
→ Archivo
```

El Expediente no es la entidad raíz del dominio. Su creación es consecuencia
de una Decisión sobre la Intervención adoptada respecto de una Solicitud de
Intervención.

La Decisión sobre la Intervención registra la autoridad decisora, la fecha, el
resultado, el fundamento, el Fondo Interviniente cuando corresponda y el
usuario registrante.

## 4. Principios funcionales

1. Toda intervención administrativa comienza con una Solicitud de
   Intervención.
2. La solicitud puede registrarse antes de conocer el Fondo Interviniente.
3. La determinación del Fondo Interviniente es una decisión administrativa
   reservada a la autoridad competente.
4. Fondo Interviniente y procedimiento de contratación son conceptos
   diferentes y deben registrarse de forma independiente.
5. El vínculo entre solicitud, decisión, fondo, expediente y
   disposición debe conservarse permanentemente.
6. El análisis previo de la Solicitud forma parte del proceso de decisión y no
   constituye una entidad administrativa autónoma. La actuación registrada es
   la Decisión sobre la Intervención.
7. Los expedientes existentes deben poder continuar administrándose durante
   la transición al nuevo modelo.
8. Las reglas funcionales no documentadas requieren definición y aprobación
   antes de implementarse.

## 5. Documentos normativos del proyecto

La documentación funcional se interpreta en el siguiente orden:

1. `docs/DOCUMENTO_MAESTRO.md`
2. `docs/MODELO_DOMINIO_v2.md`
3. `docs/MODELO_DOMINIO_v2_IMPLEMENTACION.md`
4. `docs/MODELO_DOMINIO.md`, como referencia del modelo anterior
5. Documentos de sprint y commit, como antecedentes históricos

Los documentos de sprint y commit describen la evolución del sistema, pero no
pueden introducir reglas de negocio que contradigan el Documento Maestro o el
Modelo de Dominio v2.

## 6. Estado de la implementación actual

### Hito: Versión demostrable

**Estado: ALCANZADO**

Base funcional: **SIGD-ST — Fondo Compensador v1.0.0**.

Validaciones del hito:

- D1 — Escenario Oficial de Demostración: **APROBADO**.
- D2 — Paquete Demostrativo Reproducible: **APROBADO**.
- D3 — Ensayo General Institucional: **APROBADO**.

Dictamen: **VERSIÓN DEMOSTRABLE LISTA CON OBSERVACIONES**.

Bloqueantes funcionales: **NINGUNO**.

La demostración recorre la Mesa de Control, la Solicitud de Intervención, la
decisión administrativa, la relación Solicitud → Expediente —incluido el caso
1:N—, la próxima acción, el proveedor seleccionado, la preparación
administrativa, el checklist y la validación. También demuestra la
incorporación de una OP, el estado `PENDIENTE_REVALIDACION`, la revalidación,
el control Proveedor ↔ OP, los resultados `COINCIDE`, `HABILITADO` y
`CUIT_DIFERENTE`, la regularización explícita y el tratamiento de múltiples OP.
El circuito concluye con una Disposición por OP, generación de DOCX,
formalización, cierre, archivo y timeline durable.

Fuera del repositorio existe el paquete `SIGD_ST_DEMO_V1.zip`. Contiene sólo
datos y documentos ficticios, una base PostgreSQL y un storage aislados, los
checkpoints CP2, CP4, CP5 y CP7, restauración controlada, verificación mediante
los resultados `DEMO LISTA` y `DEMO NO LISTA`, protecciones contra el uso
accidental del entorno de desarrollo, manifests SHA-256 y una guía del
presentador. El ZIP, los dumps y sus storages no forman parte del repositorio.

Las siguientes observaciones son **NO BLOQUEANTES PARA LA VERSIÓN
DEMOSTRABLE**:

- ampliar las instrucciones de arranque de la demo;
- documentar los puertos esperados, sus posibles colisiones y la configuración
  del storage demo;
- mejorar la actualización visual inmediata después de determinadas
  mutaciones;
- reducir el scroll vertical del Expediente;
- mejorar la legibilidad secundaria para proyección;
- ampliar eventualmente la guía para un presentador que no conozca SIGD-ST.

“Versión demostrable” no significa “despliegue institucional productivo”. La
V1 demostrable permite presentar y validar funcionalmente el circuito. Para
una utilización institucional productiva permanecen fuera de este hito, entre
otros aspectos, la autenticación productiva, el despliegue institucional
definitivo, una estrategia operativa de backup y restauración, los
procedimientos institucionales, el procedimiento anual definitivo de UC y las
integraciones futuras con sistemas externos. Estos límites no constituyen
defectos de la versión demostrable.

### Hito E3 — Sistema de Diseño SIGD-ST v1.0

**Estado visual: APROBADO.** La revisión autenticada cubrió los seis apartados de Expediente Inteligente. El [Sistema de Diseño SIGD-ST v1.0](SISTEMA_DISENO_SIGD_ST.md) establece los estándares de presentación y accesibilidad. El [registro de avance de FC03](CONSOLIDACION_INTERMEDIA_FC03.md) documenta el alcance y la evidencia de aceptación.

## 7. Hoja de ruta

E4-A está aprobada funcional y visualmente para Fondo Compensador. E4-B se validó el 09/12/2026, incluida la integridad del Word descargado después del archivo. E4-C queda pendiente. Véase la [evidencia de E4-B](CONSOLIDACION_INTERMEDIA_FC03.md#e4-b--generación-emisión-descarga-e-integridad-documental).

FC03-FIX-01 comprueba el saldo contractual dentro de la transacción de emisión. Bloquea el exceso por contratación antes de generar el Word y permite los pagos parciales dentro del importe vigente. [Registro de verificación](FC03_FIX_01_VALIDACION.md)

1. **E5 — Persistencia durable de borradores de disposiciones FC.** Desarrollo y validación funcional completos. La consolidación se registra en el commit de cierre de E5. E5-A incorporó persistencia por OP en PostgreSQL con la migración `20261209_0027`. E5-B integró el editor y el control de concurrencia. E5-C se aprobó el 09/12/2026 e incluyó un reinicio real del backend. E5-D reúne la evidencia y corrige el aviso transitorio de formalización. Véase la [consolidación E5](CONSOLIDACION_INTERMEDIA_FC03.md#e5--persistencia-durable-de-borradores-de-disposiciones-fc).
2. **SI-01 — Incorporación de solicitudes SUNA.** Cerrada con la aprobación funcional y visual de SI-01-C del 15/12/2026. Véase el [registro de validación](SI_01_C_VALIDACION.md).
3. **MC-01 — Mesa de Control general operativa básica.** Consolidada tras la validación del operador del 15/12/2026 y la corrección de integridad económica FC03-FIX-01. Queda pendiente medir el rendimiento con volumen de producción. [Validación y revisión final](MC_01_VALIDACION.md)
4. **IMP-01 — Preparación para la implementación institucional.** Configuración, usuarios, permisos, seguridad, respaldos y migración.
5. **IMP-02 — Prueba piloto institucional.** Prueba con actuaciones reales bajo el régimen normativo aplicable.
6. **IMP-03 — Implementación institucional de Fondo Compensador.**
7. **Etapas posteriores.** Incorporación de CUFP, SAE y restantes módulos.

**N-01 — Adecuación normativa.** Es una línea de trabajo independiente y paralela a la hoja de ruta. Las novedades normativas y las instrucciones operativas de DGCyE se analizarán progresivamente conforme se reciban. La actualización normativa no condiciona el avance de SI-01, MC-01 ni de las tareas preparatorias independientes del régimen de contrataciones. La incorporación del Decreto 2147/2026 permanece pendiente de instrucciones operativas de DGCyE. E4-A conserva el motor normativo vigente y los fundamentos de las disposiciones históricas.

Antes de utilizar institucionalmente el motor de disposiciones, deberá verificarse su adecuación al régimen normativo aplicable.

### Decisiones de E4-A

- Generar un DOCX editable por OP a partir del borrador y de los datos del circuito vigente. Descargarlo como `DISPOSICION_FC_{numero}-{anio}.docx`. La contratación aporta el concepto y la OP aporta el importe bruto. El ejercicio de imputación se registra por separado.
- Conciliar el total de facturas, notas de débito y notas de crédito contra el bruto de la OP al emitir. El cálculo usa `Decimal` y conserva el signo de las notas de crédito ya negativas. Cualquier diferencia bloquea la emisión.
- Mostrar el TOTAL incluso con un único comprobante. Presentar retenciones y neto con los datos disponibles. Mostrar forma de pago cuando esté informada y CBU cuando supere la validación de formato y dígitos verificadores. Esa validación no acredita titularidad bancaria.
- Mantener el diseño en una plantilla de presentación libre de datos de proveedor y cuenta. La aprobación visual cubrió los modelos A, B, C y el caso mixto de comprobantes.

Registrar como mejora pendiente los mensajes de error de conexión en castellano, incluido el equivalente de «Failed to fetch».

### Preparación institucional del catálogo de establecimientos

**PRE-01-B1, B1.1 y B1.2 cerradas.** Las migraciones `20261216_0029` a `20261217_0032` incorporan el catálogo PostgreSQL, el importador controlado y las referencias por UUID en solicitudes y expedientes. La comprobación final confirmó 54 establecimientos activos, 45 urbanos y 9 rurales, un CUEE pendiente (`033AE001`), herencia del vínculo al expediente derivado, múltiples establecimientos en el alta manual y cero vínculos huérfanos o duplicados tras reiniciar el backend. El padrón fuente se conserva para carga manual según DI-001. [Validación y mejoras diferidas](PRE_01_B1_ESTABLECIMIENTOS.md)

### Maestro institucional de proveedores

**PRE-01-B2.1 cerrada.** El maestro PostgreSQL incorpora controles fiscales, permisos explícitos, historial administrativo y razón social histórica para nuevas contrataciones mediante la migración `20261217_0033`. La importación SICOINCE requiere vista previa y confirmación expresa. La validación del 17/12/2026 confirmó 25 altas, una actuación por proveedor y una segunda vista previa sin candidatos a alta. También comprobó la disponibilidad del proveedor importado en el selector de Fondo Compensador. El padrón real se conserva fuera de Git y la carga institucional se hará según DI-001. [Validación final y pendientes de PRE-01-B4](PRE_01_B2_1_D_VALIDACION.md)

### Configuración institucional y Liquidaciones de Pago

**PRE-01-B2.2-B cerrada técnica y funcionalmente.** La conformidad manual de V04 del 19/12/2026 completó la matriz V01 a V06. B22-INC-01 adopta el número de Liquidación de Pago SICOINCE como identidad del pago distrital y la revisión `20261217_0035` protege su unicidad por distrito, fondo, ejercicio y correlativo. El artículo 2° usa la identidad confirmada y el artículo 4° conserva la imputación acreditada. El cierre abarca la implementación y validación técnica y funcional en prueba. N-01 se mantiene abierta para la adecuación institucional. [Acta y matriz final](B22_CIERRE_01.md)

La interfaz consulta la evaluación general antes de habilitar la emisión. La siguiente transición propuesta es aprobar el alcance y la priorización de PRE-01-B4, comenzando por las acciones contextuales de Fondo Compensador. La implementación de PRE-01-B4 queda pendiente de autorización. [Inventario de interfaz](PRE_01_B4_INVENTARIO_UX.md)

DF-05 fija la fórmula institucional completa para nuevas disposiciones FC. DF-06 se validó con configuración de prueba en un clúster separado. B22-CONS-01 confirmó el archivo del caso positivo y la identidad binaria del Word. B22-CONS-02 formalizó un protocolo complementario y B22-CONS-03 verificó sus escenarios en entornos aislados. [Auditoría](B22_CONS_01_AUDITORIA.md) · [Pruebas complementarias](B22_CONS_03_RESULTADOS.md)

### Alcance de SI-01

- Captura SUNA 1.0.3 obtiene el PNG de la ficha. SIGD-ST recupera el ID SUNA desde el nombre del archivo, admite sufijos de descarga de Chrome y distingue el ID de origen de la numeración interna.
- La migración `20261215_0028` registra el PNG original y el autor del alta junto con la solicitud y garantiza la unicidad del ID SUNA para esa procedencia. El visor permite consultar y descargar el original desde la solicitud y sus expedientes derivados, incluso archivados.
- El alta conserva la selección del establecimiento en el catálogo y la carga manual del solicitante, el motivo y la prioridad. Los comentarios extensos conservan el truncamiento de la ficha de SUNA.
- El catálogo de establecimientos se consolidó en PRE-01-B1. Una instalación institucional nueva según DI-001 comienza sin IDs SUNA históricos.

## 8. Decisiones pendientes

**DI-001 — Base institucional nueva e independiente.** La instalación institucional comenzará sin actuaciones administrativas previas. Se inicializará mediante las migraciones versionadas de Alembic y la carga controlada de establecimientos, proveedores, usuarios, fondos y parámetros administrativos aprobados. El entorno institucional tendrá credenciales y almacenamiento propios y quedará separado de desarrollo y pruebas. El ensayo de PRE-01-D verificará la instalación limpia y la ausencia de fixtures y usuarios de prueba en una base aislada. [Impacto de DI-001 en la auditoría](PRE_01_A_AUDITORIA_PRODUCCION.md)

**Aclaración de alcance para las próximas etapas.** Los registros actuales de desarrollo y validación son ejemplos descartables. Se pueden reinicializar las bases aisladas cuando resulte técnicamente conveniente. La preservación de esos registros, la recuperación de sus documentos faltantes y los mecanismos de regularización o migración destinados exclusivamente a conservar ejemplos quedan fuera del alcance. Se conservarán el código fuente, las migraciones, las pruebas automatizadas, las plantillas, la documentación y los archivos fuente de los padrones institucionales para su posterior importación.

Las decisiones de desarrollo priorizarán la calidad del modelo de datos institucional. Para el funcionamiento institucional siguen siendo obligatorias la integridad referencial, la trazabilidad, la persistencia y la seguridad. Continúan vigentes las restricciones de acceso a bases operativas y la separación efectiva entre entornos.

Permanece pendiente definir si el Fondo Interviniente será representado como:

- catálogo institucional; o
- entidad propia del dominio.

Hasta que exista una decisión funcional y arquitectónica aprobada, ninguna de
las dos alternativas se considera definitiva.

También deberán definirse antes de su implementación los estados, transiciones,
responsabilidades y reglas adicionales que no estén expresamente establecidos
en el Modelo de Dominio v2.

## 9. Control de cambios

Toda modificación funcional deberá:

1. identificar la regla o decisión afectada;
2. actualizar primero la documentación rectora correspondiente;
3. contar con aprobación previa;
4. mantener trazabilidad con la implementación posterior.
