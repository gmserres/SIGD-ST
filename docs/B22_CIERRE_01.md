# B22-CIERRE-01 · Cierre técnico y funcional

**PRE-01-B2.2-B cerrada.** La revisión documental de la aceptación del 19/12/2026 y de B22-CONS-01 a 03 no identifica bloqueantes técnicos o funcionales dentro del alcance aprobado. El cierre alcanza la configuración institucional persistente y el circuito de Fondo Compensador validado en entornos aislados. La autorización de uso institucional definitivo requiere verificar por separado la adecuación al régimen aplicable. **N-01 sigue abierta e independiente.**

## Matriz final de aceptación

| Prueba | Evidencia aceptada |
| --- | --- |
| V01 | Validación autenticada del control negativo y del circuito positivo hasta el archivo. Disposición 990061/2026 recuperada con identidad binaria acreditada. |
| V02 | Coexistencia de ejercicios 2026 y 2027, valor inicial vigente y cambio institucional auditado, con preservación del expediente anterior. |
| V03 | Límites temporales y selección con UC sintéticas distintas, $1.000,00 en 2026 y $2.000,00 en 2027. Rechazo de superposición, comprobación sin vigencia y bloqueos documentales y normativos acreditados en las regresiones y en V01. |
| V04 | Pruebas integradas de independencia de ejercicios, edición de fecha y rechazo de imputación ausente, ambigua o discordante. Conformidad manual final del Secretario Técnico registrada abajo. |
| V05 | Identidad canónica, separación de OP ministerial, unicidad por distrito, fondo, ejercicio y número, invalidación y sustitución trazables, exclusión de acumulados, carrera transaccional y rechazo de invalidación posterior a emisión sin efectos. |
| V06 | Persistencia y regeneración controlada, rechazo de edición o regeneración posterior a emisión, conservación de identidad, acto, historial y Word, formalización, cierre, archivo y recuperación. |

Las definiciones de V02 a V06 corresponden al protocolo nuevo aprobado en B22-CONS-02. Los resultados reutilizan la evidencia de B22-V01 y B22-CONS-01 sin atribuir aprobaciones retrospectivas al protocolo que no se recuperó. [B22-CONS-01](B22_CONS_01_AUDITORIA.md) · [Protocolo complementario](B22_CONS_02_PROTOCOLO_COMPLEMENTARIO.md) · [Resultados técnicos](B22_CONS_03_RESULTADOS.md)

### Conformidad manual de V04

El 19/12/2026, en el frontend aislado 5176, Secretaría Técnica cotejó el PDF original, los campos del borrador y el texto completo para el expediente **033-PRUEBA-V04-5/2026**. La prueba reservada quedó en borrador, sin modificación, regeneración ni emisión durante la revisión.

| Elemento | Evidencia comunicada por Secretaría Técnica |
| --- | --- |
| Liquidación | **2026-990075**, 31/12/2026, ejercicio presupuestario explícito 2026 y bruto y neto de **$430.000,00**. La OP ministerial **OP 81/2026** se distingue del pago distrital. |
| Disposición propuesta | **990075/2027**, 02/01/2027, ejercicio 2027 e imputación presupuestaria 2026. Se visualizó la advertencia no bloqueante por diferencia de ejercicios. |
| UC | Valor sintético correspondiente a 2026 y **430,00 UC**. |
| Texto | Artículo 2° con la liquidación correcta y artículo 4° con Fondo Compensador, ejercicio 2026. Referencia correcta al expediente, CUIT formateado y fórmula institucional con el distrito de General Alvarado. |

### B22-INC-01 y decisiones funcionales

**B22-INC-01 aceptada integralmente.** La evidencia conjunta cubre los criterios de DF-01 a DF-04. DF-05 y DF-06 quedaron validadas para el escenario autorizado de prueba.

| Decisión | Regla y evidencia |
| --- | --- |
| DF-01 | Unicidad vigente en PostgreSQL por distrito, fondo, ejercicio y número. Cobertura de duplicados transversales, alternativas en otro distrito y fondo, y concurrencia con un único ganador. [Pruebas](../backend/tests/test_identidad_liquidacion_pago.py) |
| DF-02 | Identidad distrital desde el encabezado SICOINCE; normalización de formatos equivalentes, valor original trazable y separación de la OP ministerial. La identificación ausente o ambigua queda pendiente. V01 y V04 acreditan la presentación. |
| DF-03 | Invalidación con motivo y responsable, exclusión económica y sustitución trazable. V05 probó el rechazo después de emitir y la igualdad de estado, vínculos, importes, historial y Word. |
| DF-04 | Una disposición por liquidación vigente y número confirmado en el artículo 2°. Se verificaron emisión transaccional, descarga e identidad binaria tras el archivo. |
| DF-05 | Fórmula institucional completa del distrito, comprobada en las regresiones Word y en V04. |
| DF-06 | Configuración de prueba del entorno positivo y validación de su ciclo hasta archivo. Los valores sintéticos de V03 y V04 tienen alcance exclusivo de pruebas. |

La UC se determina por la fecha de la liquidación y se aplica al monto contractual vigente. El ejercicio de imputación procede de un dato documental explícito o de confirmación respaldada, y se conserva en el artículo 4°. La fecha de disposición se propone desde la liquidación y admite edición antes de emitir. Los controles documentales, económicos y normativos se mantienen en el servidor. Estas reglas aceptadas técnicamente quedan sujetas a N-01 en cuanto a su adecuación institucional.

## Repositorio y transición

La evidencia técnica principal procede de 734 pruebas backend aprobadas, 76 frontend, revisiones Word y Chrome, más 86 regresiones dirigidas de la auditoría. B22-CIERRE-01 coteja esa evidencia con la conformidad manual entregada, sin volver a ejecutar las suites ni operar sobre bases auditadas.

Rama `fix-integridad-economica-fc`, con 13 commits locales por delante de su rama de seguimiento y cambios B22 pendientes de commit. El alcance candidato comprende parámetros institucionales y ejercicios, migraciones 0034 y 0035, identidad SICOINCE, habilitación de emisión, interfaz FC/Administración, plantilla, regresiones y documentación B22.

El estado al cierre comprende **73 archivos versionados modificados, 30 sin seguimiento y cero preparados en el índice**. Los cambios versionados se concentran en `backend/app`, `backend/migrations/env.py`, `backend/tests`, `frontend/src`, `frontend/tests`, la plantilla FC y los documentos de proyecto. Entre los no versionados candidatos a B22 están el normalizador de liquidaciones, el modelo de parámetros, las migraciones 0034 y 0035, los fixtures y regresiones de identidad, la API y vista de configuración institucional y los informes B22. Los no versionados de la extensión, las pruebas de navegador SUNA y `output/` se deben revisar aparte. En esta intervención se editaron cuatro documentos y se agregaron este acta y el inventario UX.

Antes de consolidar, revisar la selección de archivos y los diffs, incluidos los archivos aún sin seguimiento y los cambios compartidos con etapas previas. Las copias de la extensión SUNA, pruebas de navegador SUNA y archivos generados bajo `output/` quedan fuera de la selección B22 salvo autorización y comprobación de alcance. Excluir credenciales, datos y documentos locales. El fixture V04 se ejecuta contra una instancia limpia descartable y utiliza dependencias de prueba, según su [registro](B22_CONS_03_RESULTADOS.md).

Propuesta: previa autorización, preparar un commit local B22 con migraciones, implementación, pruebas y cierre documental revisados en conjunto. Reproducir la instalación y verificaciones desde un checkout limpio del commit antes de proponer su integración. Revisar por separado los 13 commits ya locales frente a la rama de destino y acordar la publicación e integración. Esta propuesta no autoriza operaciones Git.

La próxima transición es aprobar el alcance de [PRE-01-B4](PRE_01_B4_INVENTARIO_UX.md) y priorizar navegación y acciones contextuales antes de rediseñar densidad y orden de bandejas. DI-001 sigue vigente: la futura base institucional comienza vacía y los datos de pruebas son descartables.
