# Protocolo de pruebas funcionales locales — FIX FC 03

Usar exclusivamente una instancia local con base de prueba aislada y registros
ficticios. No cargar CUIT, nombres, escuelas, expedientes u OP reales. Crear dos
proveedores de prueba con CUIT válidos ficticios distintos, P1 y P2.

## Preparación

1. Crear un expediente de prueba desde alta manual y otro desde una Solicitud de
   Intervención aprobada.
2. En ambos, agregar dos contrataciones para P1 y una para P2: P1-A por
   `$100.000,00`, P1-B por `$50.000,00` y P2-A por `$80.000,00`.
3. Confirmar que el alta completa se guarda de una vez y que el total vigente
   mostrado es `$230.000,00`.

## Contrataciones y órdenes de pago

1. Para P1-A cargar OP de `$60.000,00` brutos y `$55.000,00` netos. Debe quedar
   vinculada a P1-A; su ejecución es 60% y el saldo `$40.000,00`.
2. Cargar una segunda OP de `$40.000,00` brutos para P1-A. Debe aceptarse; una
   OP adicional positiva para P1-A debe bloquearse por falta de saldo.
3. Cargar una OP de `$70.000,00` de P2-A. Debe aceptarse pese a pertenecer a
   otro proveedor; las métricas P2-A son independientes de P1.
4. Analizar una OP cuyo CUIT no coincide con el proveedor asociado. Debe
   bloquear el análisis/continuidad y no sumar sus importes.
5. Analizar CUIT coincidente y razón social distinta. Debe mostrar advertencia,
   persistir el bruto obtenido del análisis y no exigir duplicar manualmente
   datos económicos.
6. Repetir un número de OP vigente. Debe rechazarse. Invalidar una OP sin
   disposición con motivo; no debe borrar el archivo y el acumulado debe
   disminuir por su bruto. Incorporar después una OP correcta.
7. Reducir P2-A a `$69.999,99` con OP válida por `$70.000,00`; debe rechazarse.
   Reducir a `$70.000,00` con motivo; debe aceptarse y aparecer en el historial
   con usuario/fecha y los dos valores.
8. Intentar invalidar una OP con disposición emitida. Debe rechazarse y
   conservarse el documento y acto.

## Roles, estados y regularización histórica

1. Repetir una modificación contractual como usuario sin rol autorizado; el
   backend debe responder 403. Administrador y Secretario Técnico pueden
   operar.
2. Confirmar que no se modifica un expediente cerrado, desistido o archivado.
3. En la copia de prueba de datos históricos, verificar que importes y
   asociaciones permanezcan nulos hasta la regularización explícita. Asociar
   una OP histórica apta y revisar actor, fecha, CUIT, bruto y contratación.
   La migración no puede completar esos valores automáticamente.
4. Confirmar que próxima acción, completitud y cierre presentan el mismo paso
   pendiente. Revisar varias disposiciones en el expediente y que cada OP
   conserve su disposición correspondiente.
5. Completar disposiciones y formalizaciones ficticias, cerrar el expediente y
   verificar la casilla de confirmación por teclado y mouse.

## Resultados esperados y criterios de aprobación

- Total contratado: `$230.000,00` (contrataciones vigentes); tras OP de
  `$60.000,00`, `$40.000,00` y `$70.000,00`, acumulado válido
  `$170.000,00`, saldo `$60.000,00`.
- OP inválidas no integran el saldo vigente; OP brutas sí, independientemente
  de las retenciones/neto.
- Ningún error parcial deja expediente sin sus contrataciones (o viceversa).
- No se cierra con asociaciones, CUIT, límites económicos, disposiciones o
  formalizaciones pendientes.
- Registrar para cada caso rol, hora, identificador ficticio, respuesta
  observada y resultado. Para concurrencia usar además el protocolo PostgreSQL
  con transacciones independientes; SQLite no constituye evidencia de bloqueo.
