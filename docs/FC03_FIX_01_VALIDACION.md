# FC03-FIX-01 · Integridad económica en la emisión

## Causa y corrección

El saldo negativo observado en MC-01-D procedía del fixture E21B. La prueba de auditoría con otro expediente sintético confirmó que la persistencia de emisión validaba el vínculo y la identidad del proveedor, pero aceptaba emitir con exceso contractual preexistente.

La persistencia toma el bloqueo del expediente que comparten las operaciones económicas y consulta las contrataciones vigentes dentro de esa transacción. Para cada contratación suma los importes brutos de las OP vigentes con número identificado, aplicando la misma expresión que usa el circuito contractual. Solo un exceso produce rechazo. Cada contratación se evalúa por separado. Se admiten tanto el pago parcial dentro del importe vigente como el saldo cero.

El error de dominio identifica la contratación, el importe vigente, el total de OP válidas y el exceso. Se verifica el saldo antes de preparar el Word, consumir la versión del borrador o persistir el acto. El historial de emisión depende del éxito de la operación. La revisión identificó un único servicio de emisión por OP. La ruta HTTP histórica de emisión global está deshabilitada y la persistencia compartida aplica el control incluso si recibe una emisión sin OP.

## Verificación

Se utilizaron datos sintéticos en PostgreSQL aislado. Las pruebas de emisión cubrieron saldo negativo preexistente, pago parcial, saldo cero, exclusión de OP invalidada, exceso independiente por contratación, bloqueo concurrente y ausencia de cambios en disposición, borrador, historial y generación Word ante el rechazo. La suite también incluye las regresiones de formalización y cierre. El expediente observado y los registros de validación se conservaron.

Pasaron 711 pruebas backend mediante el ejecutor seguro sobre `sigdst_fc03_upgrade_test` y 74 pruebas frontend. También pasaron el typecheck, el build y los controles Git. El conteo backend corresponde al árbol de validación local, que conserva pruebas preexistentes fuera de la consolidación.
