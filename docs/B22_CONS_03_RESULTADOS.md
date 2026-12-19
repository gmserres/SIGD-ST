# B22-CONS-03 · Resultados de V02 a V06

Se ejecutó el [protocolo complementario autorizado](B22_CONS_02_PROTOCOLO_COMPLEMENTARIO.md). Los controles técnicos pasaron. Secretaría Técnica otorgó conformidad manual a V04 el 19/12/2026. PRE-01-B2.2-B quedó cerrada en B22-CIERRE-01 y N-01 sigue abierta. [Acta y matriz final](B22_CIERRE_01.md)

| Prueba | Evidencia de aceptación técnica |
| --- | --- |
| V02 | Se creó un expediente 2026, se cambió el ejercicio institucional a 2027 y se creó un expediente 2027 con el valor inicial del sistema. Se conservó el número y ejercicio del expediente 2026 y quedó un único evento de cambio con actor y valores. Se reutilizó la regresión vigente de permisos, persistencia entre instancias y rechazo de numeración discordante. |
| V03 | El 31/12/2026 seleccionó UC sintética $1.000,00 y calculó 430 UC con $430.000,00 de base. El 01/01/2027 seleccionó $2.000,00 y calculó 215 UC. El servicio rechazó alta superpuesta y la consulta del día sin vigencia devolvió cero configuraciones. La liquidación 2026 conservó su contexto después de cambiar de ejercicio y fechar la disposición en 2027. Se reutilizaron las regresiones de falta de vigencia, límites, conservación del encuadre, documentación y rechazo normativo, junto con el escenario A. |
| V04 | En el caso automatizado, la disposición de ejercicio 2027 conservó la imputación 2026 y el valor UC de la liquidación del 31/12/2026. La fecha inicialmente propuesta fue 31/12/2026 y el acto quedó fechado el 02/01/2027. El artículo 4° reflejó 2026 en la vista previa y en el texto emitido. La emisión fue rechazada con imputación ausente o ambigua. Se rechazó sobrescribir un ejercicio explícito y se rechazó emitir con un artículo 4° guardado que discrepaba de la imputación. |
| V05 | Se rechazó invalidar una liquidación vigente vinculada a una disposición emitida en un expediente todavía activo. Se compararon antes y después el documento, vínculo, acto, economía, historial, borrador y Word. Se amplió la regresión PostgreSQL para acreditar un solo ganador concurrente y la admisión de idéntico número en otro distrito y en otro fondo. |
| V06 | El endpoint rechazó la edición y la regeneración de un borrador ya emitido. Se verificó igualdad pre y post de versión, texto, datos del acto, identidad de la liquidación, historial y bytes de la descarga definitiva. Para el ciclo archivado se reutilizó el cotejo binario de B22-CONS-01. |

La suite backend completa pasó **734 pruebas** en un clúster PostgreSQL temporal distinto. El [fixture integrado](../backend/tests/preparar_b22_cons03.py) usa la API autenticada de una instalación V04 vacía en puertos exclusivos, y verifica la identidad y revisión antes de escribir. Requiere `httpx`, `reportlab` y el entorno local preparado. Los controles posteriores de solo lectura confirmaron que A conserva su borrador versión 4 y cero disposiciones y que B conserva el archivo, la disposición 990061/2026 y sus 24 actuaciones. No hubo cambios de código productivo ni de reglas. Los valores UC del entorno adicional son sintéticos.

## Revisión manual de V04

La instancia C usa frontend `http://127.0.0.1:5176`, backend `http://127.0.0.1:8003` y `sigdst_b22_v04_manual_test` en el clúster local del puerto 55437. Las credenciales de Secretaría Técnica de prueba se guardaron en `acceso-manual.txt` dentro del directorio temporal `SIGDST-B22-V04-*`. No se versionan.

1. Ingresar al frontend C y abrir el expediente **033-PRUEBA-V04-5/2026** (`EXP-000005`). En Documentos consultar `DOC-000030`, Liquidación de Pago **2026-990075**, y abrir el PDF sintético. Identificar fecha 31/12/2026 e imputación presupuestaria explícita 2026.
2. Abrir Disposición → Texto de la disposición. El borrador **990075/2027**, versión **2**, está guardado y pendiente de emisión. Comparar la fecha de disposición 02/01/2027, ejercicio de disposición e institucional 2027 y ejercicio de imputación 2026.
3. Confirmar que el artículo 4° imputa al ejercicio 2026 y que la UC usada es **$1.000,00** según la fecha de liquidación, con **430,00 UC** sobre $430.000,00. La UC sintética 2027 es $2.000,00 y no corresponde al caso. Revisar la vista previa con la fórmula institucional y registrar la conformidad o el ajuste funcional requerido. No hace falta emitir este borrador ni repetir B22-V01.

La revisión manual indicada arriba se completó sobre el borrador reservado, que no se modificó, regeneró ni emitió durante la intervención. Las mejoras UX siguen diferidas y la configuración de prueba no constituye validación normativa institucional.
