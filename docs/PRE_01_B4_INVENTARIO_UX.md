# PRE-01-B4 · Inventario de interfaz para la transición

Este registro reúne pendientes del recorrido de Fondo Compensador durante B22-V01, DF-06 y verificaciones posteriores. La tabla conserva la evidencia de partida y el estado actualizado tras el cierre de B4.2. [Evidencia B22-CONS-01](B22_CONS_01_AUDITORIA.md) · [Cierre B22](B22_CIERRE_01.md)

| Incidencia | Estado y prioridad propuesta | Evidencia y alcance | Criterio de aceptación |
| --- | --- | --- | --- |
| UX-11 · Continuidad contextual y pestaña de destino | Cerrada en B4.2 · validación manual | B22-V01 positivo. «Registrar formalización» enfoca la disposición y el modal comienza en General. Abarca navegación entre próximo paso, liquidación y disposición. | La acción abre el objeto y la pestaña que corresponden, incluida Formalización. Al cerrar o volver, se conservan filtros, selección y contexto. La apertura ordinaria mantiene su destino esperado. |
| UX-11 · Cierre y archivo duplicados | Cerrada en B4.2 · validación manual | Observado por Secretaría Técnica en Próxima acción y Completitud. Se refiere a mandos y mensajes duplicados en cierre y archivo. | Una acción principal contextual por operación. El resumen conserva controles y explicaciones necesarios, con confirmación inmediata legible y sin avisos redundantes. |
| UX-11 · Propuesta frente al acto definitivo | Resuelta en B4.2 · verificación técnica | B22-V01 negativo. General indica «No registrado» para campos del acto sin emisión, mientras el editor conserva la propuesta. La persistencia se verificó. | Distinguir explícitamente datos propuestos y definitivos. Si hay borrador, consultar sus valores sin representarlos como definitivos. Una vez emitido, mostrar la instantánea del acto. |
| UX-12 · Distribución y redundancias | Cerrada en B4.1 · aprobación técnica y visual | B22-V01 y DF-06. Tarjetas, campos breves y botones sobredimensionados, desplazamiento evitable y datos repetidos. Abarca todo FC. | Chrome al 100 % en 1920 × 1080 y 1366 × 768, con capturas reales. Grillas adaptativas de dos a cuatro columnas, sin desplazamiento horizontal innecesario. Reducir el vertical y la repetición, con jerarquía clara y legibilidad. |
| B22-OBS-01 · Nomenclatura residual | Cerrada en B4.4 · validación manual aprobada | Persisten referencias a «OP» y «Órdenes de Pago» en control de proveedor, actividad reciente y Completitud. La nomenclatura central de liquidación quedó validada. | Usar «Liquidación de Pago» en esas tres superficies para referencias al pago distrital. Conservar «Orden de Pago ministerial» donde corresponda, los adjuntos originales y el texto histórico emitido. |
| UC · Presentación uniforme | Precisión corregida y verificada · revisión visual media | B22-OBS-03/04 y V04 acreditan 430,00 UC, distinción de valor unitario y cantidad y uso de la vigencia aplicable. | Dentro de UX-12, preservar como regresión la visualización a dos decimales y la distinción entre base contractual, unidad, cantidad y vigencia. Conservar precisión interna y umbrales. |
| Orden de bandejas | Cerrado en B4.3 · validación manual aprobada | Solicitud de cierre B22-CIERRE-01. La consulta de expedientes ordena por secuencia y Mesa de Control ofrece orden configurable. No se acreditó un orden descendente por alta en todas las bandejas. | Acordar las bandejas afectadas y el campo de creación de cada entidad. En ellas, mostrar por defecto las altas recientes primero, con desempate estable. Conservar filtros y órdenes explícitos, y evitar aplicar este cambio al historial o a órdenes de prioridad aprobados. |

El bloqueo normativo previo a emitir, el guardado de borrador con imputación pendiente, la presentación del CUIT, la duplicación de encabezados del borrador y la fórmula institucional ya cuentan con evidencia de corrección. Se preservan como regresiones. [B22-COR-01](PRE_01_B2_2_B_CONFIGURACION_INSTITUCIONAL.md#b22-cor-01--revalidación-y-continuidad) · [Aceptación manual](B22_CIERRE_01.md#conformidad-manual-de-v04)

Al definir el alcance completo de PRE-01-B4, incorporar los pendientes ya registrados de [Establecimientos](PRE_01_B1_ESTABLECIMIENTOS.md#mejoras-visuales-diferidas) y [Proveedores y SICOINCE](PRE_01_B2_1_D_VALIDACION.md). Este inventario concentra las observaciones de B22 sin duplicar esos registros.

## Actualización PRE-01-B4.2

Con la orientación visual de B4-A aprobada, B4.2 implementó el destino específico de Formalización, la separación de la navegación y el comando de cierre o archivo y la presentación diferenciada de la propuesta. PRE-01-B4.2 quedó cerrada con la aprobación manual de los expedientes 033-PRUEBA-V04-1/2026 y 033-PRUEBA-V04-7/2026. El segundo verificó el acceso al control de proveedor y la apertura en Texto tras un cotejo favorable. El [detalle de transiciones y pruebas](PRE_01_B4_2_CONTINUIDAD_OPERATIVA.md) reúne los destinos e indica dónde continúa siendo necesaria una confirmación explícita.

- **B4.1** incluye el alta manual de expedientes, el formulario panorámico y la tabla de contrataciones, además de UX-12.
- **B4.3** tiene como requisito confirmado el orden descendente por fecha real de creación, con desempate estable.
- **B4.4** completó la revisión de consistencia visual y terminológica. N-01 sigue abierta.

## Actualización PRE-01-B4.1

UX-12 quedó implementada y la distribución general fue aprobada al 100 %. Editor y alta manual aprobados visualmente. Se aplicaron los ajustes puntuales del ancho de los paneles de liquidación, las columnas de contrataciones y la acción equivalente de validación. El operador aprobó los ajustes y se cerró B4.1. El [informe B4.1](PRE_01_B4_1_PANORAMICA.md) registra los cambios y las comprobaciones en ambas resoluciones. B4.2 permanece cerrada. B4.3 y B4.4 continúan según sus respectivos registros.

## Actualización PRE-01-B4.3

Se implementó fecha real de creación descendente en Solicitudes y Expedientes y dentro de las prioridades existentes de Mesa de Control. Se conservan filtros, búsquedas, órdenes manuales y cronologías de actuaciones. Los registros anteriores sin fecha comprobable quedan al final de su agrupación. El [informe B4.3](PRE_01_B4_3_ORDEN_BANDEJAS.md) documenta el relevamiento, la migración y los controles. El operador validó las tres bandejas y se cierra B4.3.


## Actualización PRE-01-B4.4

Se unificaron las referencias distritales a Liquidación de Pago, los títulos de actividad y la presentación de control de proveedor, Completitud y confirmación de cierre. Se retiraron avisos o mandos equivalentes sin ocultar bloqueos. Las referencias ministeriales y el contenido histórico original se preservan. El [informe B4.4](PRE_01_B4_4_CONSISTENCIA.md) registra los casos, las pruebas y la evidencia visual. N-01 sigue abierta.


## Registro de aprobación de PRE-01-B4.4

El operador aprobó los cuatro bloques. B4.4-V03 verificó la acción única de cierre, su advertencia, fecha y conformidad explícita con el botón deshabilitado mientras falta marcar la casilla. El expediente de prueba quedó sin cerrar durante la revisión. El cierre integral incorpora la aprobación manual del ajuste residual de navegación lateral. La integración a main queda para una autorización específica.

## Observación residual B4.1 · Barra lateral

La revisión final detectó que la navegación lateral se desplazaba con los expedientes extensos. Se ajustó su posición en escritorio y su desplazamiento interno para alturas reducidas. El operador aprobó el ajuste tras desplazarse hasta el final del Historial de 033-PRUEBA-V04-8/2026. PRE-01-B4 queda cerrada. El [informe de consolidación](PRE_01_B4_CIERRE.md) reúne los cuatro commits y los controles finales. N-01 permanece abierta.
