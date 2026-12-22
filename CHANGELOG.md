# CHANGELOG

## ADM-01-E

- Regresión integral de Administración e instalación aislada desde PostgreSQL vacío hasta `20261217_0038`. Se comprobó el bloqueo sin rangos de UC y el circuito sintético de Fondo Compensador hasta archivo con recuperación idéntica del Word emitido.
- Se recuperó la formulación individual de DF-ADM-04 a DF-ADM-06 y se verificó su correspondencia con la implementación. Secretaría Técnica aprobó E1 y E2 y autorizó E3 sujeto a los controles de integración.

## ADM-01-D2

- Secretaría Técnica aprobó de forma definitiva el catálogo de solo consulta, sus metadatos, permisos e inmutabilidad documental el 22/12/2026. Fondo Compensador muestra un modelo textual versionado y un recurso Word sin versión propia registrada.
- OBS-01 aprobada. Usuarios y Plantillas documentales se presentan por separado y la regresión de Usuarios en Chrome quedó completada. Alembic permanece en `20261217_0038`.

## ADM-01-D1

- Secretaría Técnica aprobó funcionalmente la gestión de usuarios tras ocho pruebas manuales. Se ajustó el espaciado de formularios y se diferenció el detalle expandido del historial.
- ADM-01-D1 cerrada con conformidad visual definitiva del 22/12/2026. La recuperación excepcional del administrador sintético quedó auditada en la actuación 17 y preservó los usuarios y la auditoría previa.
- La presentación de valores anteriores y posteriores queda como referencia para una mejora transversal de auditoría. Plantillas queda pendiente y la integración se reserva para ADM-01-E.

## ADM-01-C3

- Secretaría Técnica dio por satisfecha la validación integrada de Fondos y Unidad de Contratación con la evidencia acumulada de ADM-01-C1 y ADM-01-C2.

## ADM-01-C2

- Secretaría Técnica aprobó DF-ADM-03 a DF-ADM-06 y la vista de consulta del catálogo institucional FC, CUFP, SAE y FP. Fondo Compensador conserva el único circuito disponible. OTRO permanece como clasificación interna.
- La identificación de nuevas liquidaciones queda limitada al circuito de Fondo Compensador. Se preservan las referencias históricas y la unicidad por distrito, fondo y número canónico.
- Se alinearon verticalmente los títulos y el botón de regreso en el encabezado compartido de Administración. Queda pendiente confirmar posibles series paralelas de SICOINCE. La integración se reserva para ADM-01-E.

## ADM-01-C1

- Secretaría Técnica aprobó V01–V08 y los ajustes finales de consulta y auditoría de UC. La integración se reserva para ADM-01-E.
- El alta solicita normativa, valor, fecha desde y organismo emisor. Tras la confirmación, el sistema guarda en una transacción el cierre de la vigencia anterior, el nuevo valor y la auditoría. La revisión Alembic `20261217_0037` impide vigencias superpuestas.
- Los valores nuevos conservan automáticamente los rangos y fundamentos existentes. La administración de rangos y la visualización de equivalencias monetarias quedan para N-01. La presentación amigable del detalle JSON queda como mejora transversal de auditoría.

## ADM-01-A y ADM-01-B

- Relevamiento y reorganización de Administración en cuatro secciones independientes, con ficha institucional, catálogos alternables y configuración UC en su propia sección.
- Secretaría Técnica aprobó la interfaz y navegación de ADM-01-B. OBS-01 a OBS-04 verificadas manualmente, OBS-05 diferida a ADM-01-C y OBS-06 descartada. La integración se reserva para ADM-01-E.

## PRE-01-B2.2-B — B22-CIERRE-01

- Cierre técnico y funcional tras la aceptación de B22-V01 a V06 y la conformidad manual de V04 del 19/12/2026. B22-INC-01 aceptada integralmente.
- DF-05 y DF-06 validadas para el escenario de prueba. N-01 sigue abierta e independiente de este cierre.
- Pendientes de interfaz reunidos para la aprobación de alcance de PRE-01-B4.

## PRE-01-B2.2-B — B22-CONS-01

- Consolidación intermedia de B22-V01 aprobada el 19/12/2026. DF-05 y DF-06 validadas en el entorno de prueba.
- Auditoría de ambos escenarios, identidad binaria del Word archivado y registro de observaciones diferidas. B22-V02 a V06 y N-01 siguen pendientes.

## PRE-01-B2.2-B — B22-COR-01

- DF-05 incorpora la fórmula institucional completa del Consejo Escolar de General Alvarado. DF-06 queda documentada con respaldo normativo histórico y con la preparación manual pendiente por el solapamiento de vigencias en la base aislada.

- Consulta anticipada de impedimentos de emisión y edición del borrador disponible.
- Ajustes en próxima acción, terminología, presentación de UC, imputación y vista previa de disposiciones FC.
- Escenario negativo conservado para revalidación. Emisión positiva manual pendiente.

## PRE-01-B2.2-B — B22-INC-01 · Liquidaciones de Pago

- Identificación SICOINCE y unicidad vigente por distrito, fondo, ejercicio y número mediante Alembic `20261217_0035`.
- Trazabilidad del identificador original, la invalidación y la sustitución. Fondo Compensador utiliza «Liquidación de Pago» para el pago distrital y en el artículo 2° de las nuevas disposiciones.
- Validación manual pendiente desde B22-V01, paso 6. N-01 sigue independiente y UX-12 queda para PRE-01-B4.

## PRE-01-B2.1 — Maestro institucional de proveedores y SICOINCE

- La migración `20261217_0033` refuerza la identidad fiscal del proveedor e incorpora historial de altas, ediciones y cambios de estado. Administrador y Secretario Técnico administran el maestro. Las nuevas contrataciones guardan la razón social histórica.
- El importador SICOINCE valida y clasifica el CSV antes de confirmar. Las nuevas altas y sus actuaciones se guardan en una misma transacción. Las coincidencias, diferencias e inactivos se omiten. El historial muestra la hora argentina con segundos y en formato de 24 horas.
- Validación aprobada el 17/12/2026 con 25 altas activas, persistencia después de reiniciar y una segunda vista previa sin nuevas actuaciones. El padrón privado permanece fuera de Git. [Registro de validación y mejoras diferidas](docs/PRE_01_B2_1_D_VALIDACION.md)

## PRE-01-B1 — Maestro institucional de establecimientos

- Las migraciones `20261216_0029` a `20261217_0032` incorporan el catálogo PostgreSQL, la administración con baja lógica, la importación CSV en dos pasos y las referencias por UUID con abreviatura histórica. Los expedientes derivados heredan la referencia y los expedientes manuales admiten varios establecimientos.
- La validación aprobó 54 establecimientos activos, 45 urbanos y 9 rurales, con un único CUEE pendiente (`033AE001`). PostgreSQL confirmó cero vínculos huérfanos y duplicados y conservó los resultados después del reinicio.
- Se versiona el padrón fuente conciliado para carga manual en la futura base nueva de DI-001. Quedan diferidos el orden numérico natural, la paginación, el modal compacto, las pestañas en Administración y el ajuste de autocompletado del navegador. [Registro de validación](docs/PRE_01_B1_ESTABLECIMIENTOS.md)

## FC03-FIX-01 — Integridad económica en la emisión

- La transacción de emisión comprueba el acumulado bruto de OP válidas de cada contratación vigente. Un exceso bloquea la emisión e identifica la contratación, el importe vigente, el acumulado y la diferencia. Se admiten pagos parciales y saldos cero.
- La generación del Word se difiere hasta superar el control económico bajo el bloqueo del expediente. [Registro de verificación](docs/FC03_FIX_01_VALIDACION.md)

## MC-01 — Mesa de Control general

- Incorpora cuatro indicadores operativos, bandeja paginada, alertas y actividad de las fuentes persistidas. La navegación reutiliza las reglas de próxima acción y conserva el contexto de la Mesa.
- El operador aprobó la validación funcional y visual el 15/12/2026. La revisión final ajustó la navegación desde las alertas de proveedor para enfocar el control de la OP correspondiente.
- La revisión confirmó que el saldo observado procedía de un fixture. FC03-FIX-01 resolvió el hallazgo separado en la persistencia de emisión. Continúa pendiente medir el rendimiento de la Mesa con volumen de producción. [Validación MC-01](docs/MC_01_VALIDACION.md)

## SI-01-C — Integración documental de solicitudes SUNA

- El formulario de Solicitudes de Intervención incorpora el PNG por selección o arrastre, obtiene el ID del nombre incluso con sufijo de Chrome y mantiene la numeración interna automática. La bandeja permite buscar por ID SUNA.
- La migración `20261215_0028` guarda el PNG original y el autor del alta en la misma transacción que la solicitud. PostgreSQL garantiza la unicidad del ID por procedencia SUNA. El visor y la descarga están disponibles desde la solicitud y sus expedientes derivados, incluso archivados.
- El 15/12/2026 el operador aprobó el flujo funcional y visual con una captura real, incluido el aviso de duplicado y el acceso a la solicitud existente. La etapa queda cerrada. [Evidencia y verificaciones automatizadas](docs/SI_01_C_VALIDACION.md)
- Para producción queda pendiente revisar los IDs SUNA históricos duplicados y disponer del catálogo definitivo de establecimientos.

## E5 — Persistencia durable de borradores de Disposiciones FC

- **E5-A.** La migración `20261209_0027` incorpora borradores persistidos por OP con atribución, versión y comprobación de datos de origen. La emisión confirma el texto y la versión y conserva la trazabilidad del borrador emitido.
- **E5-B.** El editor recupera el último borrador guardado, muestra la última modificación, protege los cambios pendientes y permite revisar conflictos sin sobrescribir las ediciones locales.
- **E5-C.** El 09/12/2026 se aprobaron las 12 pruebas funcionales autenticadas con la Disposición `990022/2026`, incluida la recuperación después de un reinicio real del backend. Los Word descargados antes y después del archivo resultaron idénticos.
- **E5-D.** Se auditó la coherencia de borrador, disposición e historial en solo lectura. El aviso de formalización se limpia al volver a consultar o entrar en solo lectura. La evidencia y el SHA-256 constan en la [consolidación FC03](docs/CONSOLIDACION_INTERMEDIA_FC03.md#e5--persistencia-durable-de-borradores-de-disposiciones-fc).

## E4-B — Emisión y descarga documental de Fondo Compensador

- Se alineó el borrador con la redacción aprobada en E4-A. Se quitaron la referencia al Art. 22 del P.B.C.P. y las inconsistencias gramaticales. El artículo 2 conserva las retenciones de la OP y muestra la forma de pago y el CBU válido cuando se informan.
- La vista previa y la disposición emitida comparten la composición Word. La descarga autenticada conserva el nombre administrativo y recupera el archivo definitivo, incluso desde el expediente archivado.
- El 09/12/2026 se validó el circuito autenticado con la Disposición `990021/2026`. La comparación externa confirmó que las dos descargas, antes y después del archivo, son idénticas. El tamaño y el SHA-256 se registraron en la [consolidación FC03](docs/CONSOLIDACION_INTERMEDIA_FC03.md).
- Quedan para E5 la persistencia durable y la revisión de «Guardar borrador». N-01 continúa pendiente de instrucciones operativas de DGCyE.

## E4-A — Word institucional de Fondo Compensador

- Se aprobó la generación editable de una disposición por OP según el maestro institucional. El documento conserva el membrete, el diseño de página, los cinco artículos y el nombre de descarga `DISPOSICION_FC_{numero}-{anio}.docx`.
- La tabla de comprobantes incluye una fila TOTAL, incluso con un único comprobante. Las facturas y notas se concilian con el bruto de la OP mediante `Decimal`. Una diferencia impide emitir. La tabla del artículo 2° presenta el detalle económico sin bordes y destaca el neto.
- Se aprobaron en Word los cuatro modelos de demostración, incluido el caso con notas de crédito y débito. Se verificaron la paginación y la separación entre bloques, párrafos y artículos.
- Se verificaron las plantillas institucionales y se retiraron los datos de ejemplo identificables de la referencia histórica. Continúan pendientes la persistencia durable de borradores y N-01, sujeta a instrucciones de DGCyE.

## E3 — Sistema de Diseño SIGD-ST v1.0

- Se consolida la interfaz de Expediente Inteligente en seis apartados con encabezado común, indicadores, bloqueos visibles, menú de usuario y componentes reutilizables.
- Se incorporan tablas compactas, modales de consulta y edición según permisos, validación con estado informado por el backend, presentación segura del texto de disposiciones e Historial con búsqueda, filtros y detalle desplegable.
- La revisión visual autenticada aprobó los seis apartados. En Historial se verificaron 85 actuaciones reales, navegación a la disposición con retorno al contexto y un resultado de 1 de 85 al combinar filtros.
- La hoja de ruta registra E4, persistencia durable de borradores, seguridad y respaldo, puesta en funcionamiento de Fondo Compensador y las prioridades posteriores SI-01 y Mesa de Control. También queda pendiente traducir al castellano los mensajes de conexión.

## FIX FC 03 — Integridad económica y contractual

- Se incorpora al núcleo común del SIGD-ST el modelo de contrataciones por expediente, con proveedor del maestro, CUIT, objeto, importes decimales, estado y responsable.
- Se agrega el historial inmutable de modificaciones contractuales y la regularización explícita de OP históricas sin inferir contratos ni importes.
- Cada nueva OP debe vincularse a una contratación; se registran CUIT, número e importe bruto analizados, se bloquean CUIT incompatibles, duplicados y excesos sobre el monto vigente.
- Se agregan invalidación auditada de OP y controles de cierre por contratación y por expediente. Las OP con disposición emitida no pueden invalidarse por el circuito ordinario.
- La migración Alembic `20261126_0023` agrega las tablas y columnas sin completar contratos o montos para registros históricos.
- El frontend permite cargar contrataciones, revisar ejecución económica y tramitar las acciones contractuales autorizadas.
- La migración y los bloqueos transaccionales aún requieren validación en una instancia PostgreSQL aislada antes de habilitar uso institucional.
- La validación de dependencias detectó cuatro paquetes con avisos altos; Vite se actualizó dentro de la versión mayor 8 y npm resolvió sus dependencias transitivas. `npm audit` quedó en cero vulnerabilidades y el build se verificó.
- Las OP sin número identificable quedan pendientes, fuera de acumulados y bloqueadas para emisión y cierre hasta reanálisis o transcripción verificada desde el archivo original, con motivo y auditoría persistente.

## Sprint 0030

- Se agrega servicio de parámetros institucionales.
- Se agregan schemas de parámetros.
- Se agregan endpoints de administración.
- Se actualiza la pantalla Administración.
- El motor de disposición usa Valor UC y Norma UC desde Administración.
- Se prepara base para numeración automática y versionado de plantillas.

## Sprint 0029

- Exportación Word institucional.

## Sprint 0028B

- Plantilla institucional definitiva.

## Ajuste PMD-001 - ID SUNA en Disposición FC

- Se agregó `id_suna` al esquema de Expediente para conservar la referencia de origen SUNA.
- Se expone y carga el ID SUNA desde el frontend.
- El Motor de Disposiciones incorpora la variable `{{ID_SUNA}}`.
- La plantilla Fondo Compensador agrega el ID SUNA en el VISTO.
- Se actualizó el esquema SQL con el campo `id_suna`.
