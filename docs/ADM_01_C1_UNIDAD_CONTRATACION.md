# ADM-01-C1 · Administración de valores de la Unidad de Contratación

**Etapa cerrada.** Secretaría Técnica otorgó conformidad funcional definitiva a V01–V08 y a las correcciones de interfaz, nomenclatura e identificación del responsable. ADM-01-C2 queda pendiente de instrucción funcional. La integración se reserva para ADM-01-E.

## DF-ADM-01

Sobre la base `9f1dbd6e8fd68a9960cbf61ac06ce1eaaa2964b9`, la sección de Administración separa Fondos y Unidad de Contratación. La UC presenta el valor aplicable según la fecha institucional, la consulta por fecha, el historial de vigencias descendente y la auditoría de configuración. El formulario solicita normativa, importe decimal, fecha desde y organismo emisor. La normativa queda como motivo de la operación en la auditoría.

La vista previa calcula el fin de la vigencia anterior como el día previo al inicio nuevo. La confirmación vuelve a calcular el plan bajo el bloqueo de la configuración institucional y compara el resultado con el mostrado. El cierre, el alta y la auditoría se guardan juntos. Los roles habilitados continúan siendo Administrador y Secretaría Técnica. No cambia el criterio de Fondo Compensador para resolver UC por fecha de Liquidación de Pago.

`POST /expedientes/administracion/uc/previsualizacion` devuelve el plan sin escribir. `POST /expedientes/administracion/uc` requiere ese plan confirmado. Los clientes del antiguo alta directa deben adoptar la secuencia nueva. El ajuste explícito del fin de vigencia conserva su endpoint y sus controles.

La migración `20261217_0037` agrega una exclusión de intervalos en PostgreSQL con ambos extremos inclusivos y fin opcional. Se aplica sobre `20261217_0036`. Si existieran vigencias solapadas en una instalación anterior, Alembic rechaza la migración sin corregir las filas automáticamente.

Si ya hay una vigencia futura, si la fecha es retroactiva o se intercala, o si la última vigencia está cerrada o inactiva, la nueva operación informa el impedimento. Una liquidación que quedaría fuera de la vigencia previa, o una referencia histórica sin fecha individual verificable, impide el cierre. Las liquidaciones y los documentos emitidos conservan sus referencias.

## DF-ADM-02 · Alcance definitivo de OBS-01 y OBS-02

El valor monetario y los rangos en UC tienen finalidades distintas. El alta reutiliza la asignación normativa anterior mediante una copia interna de límites, inclusividad, procedimientos, artículos, incisos y fundamentos. Cada copia tiene identificadores propios vinculados al nuevo valor y el registro anterior conserva los suyos. El equivalente en pesos cambia por el nuevo valor monetario. Los rangos siguen ligados a cada versión en el modelo actual. Su administración y vigencia independiente quedan para N-01.

En una instalación nueva, el primer valor puede registrarse sin rangos. El motor conserva su rechazo de determinación contractual cuando no encuentra un rango aplicable. La migración vigente permanece en `20261217_0037`.

La ficha vigente y el historial muestran exclusivamente los datos monetarios y temporales. La consulta visual, la administración normativa, el botón de rangos y las tablas de equivalencias monetarias quedan diferidos a N-01. La auditoría conserva los datos completos en el servidor y su presentación evita desplegar los rangos.

## Protocolo manual

El frontend aislado está en `http://127.0.0.1:5178` y el backend en `127.0.0.1:8016`. La base `sigdst_adm01c1_validation` se instaló desde cero hasta `20261217_0037`. Contiene un valor histórico sintético de 1.500 ARS y uno vigente de 1.677 ARS. Se dejó la vigencia actual abierta para que el operador programe el valor futuro. El frontend local usa un proxy al backend aislado.

1. Abrir Administración → Fondos y Unidad de Contratación → Unidad de Contratación. Confirmar el valor vigente y consultar una fecha del intervalo anterior.
2. Retomar V03 en «+ Nuevo valor de la UC». Ingresar normativa y organismo sintéticos, valor positivo y fecha posterior a la actual. Revisar que el formulario solo solicite los cuatro datos monetarios y que la confirmación informe la conservación normativa.
3. Revisar ambos valores y las fechas, cancelar la confirmación y comprobar que el historial de valores y la auditoría conservan su estado.
4. Volver a revisar y confirmar. Consultar el último día del valor anterior y el primero del nuevo. Verificar las dos actuaciones de auditoría y la condición Futura del nuevo valor hasta su fecha desde.
5. Con un valor futuro programado, intentar revisar una segunda alta. La operación debe informar el impedimento.

DI-001 permanece vigente. N-01 continúa abierta. La revisión de ADM-01-C1 no habilita el uso institucional. Fondos y cuentas contables quedan para ADM-01-C2.

## Evidencia

### Validación funcional

Secretaría Técnica dio por satisfactorias V01 a V08 y confirmó los ajustes finales.

| Prueba | Resultado aceptado |
| --- | --- |
| V01 | Pantalla principal y presentación del valor vigente. |
| V02 | Consulta histórica por fecha. |
| V03 | Alta con los cuatro datos monetarios de DF-ADM-02. |
| V04 | Revisión previa del nuevo valor y del cierre propuesto. |
| V05 | Cancelación de la confirmación. |
| V06 | Registro efectivo de 2.000 ARS desde el 01/01/2027. |
| V07 | Se recuperaron 1.500 ARS al 20/11/2026, 1.677 ARS al 21/11/2026 y al 31/12/2026, y 2.000 ARS al 01/01/2027. La consulta futura conservó 1.677 ARS en el encabezado vigente. |
| V08 | Secretaría Técnica aceptó la verificación informada por Codex. Dos actuaciones del mismo usuario registraron a las 18:04:04 del 21/12/2026 el cierre de 1.677 ARS al 31/12/2026 y el alta de 2.000 ARS desde el 01/01/2027. |

### Ajustes finales

Se rotuló el filtro «Consultar valor de la UC a la fecha:» y se alineó horizontalmente con el botón Consultar. La auditoría distingue el alta, el cierre de un intervalo abierto y el ajuste de un fin ya registrado. El historial consulta el nombre identificativo del usuario asociado al UUID persistido. Si el nombre falta, muestra el UUID. Los códigos de actuación, valores guardados y permisos de consulta se conservan.

Queda como mejora transversal de auditoría, sin bloquear el cierre, presentar el detalle técnico JSON en un formato legible para el operador administrativo.

Pasaron las nueve pruebas dirigidas de backend con PostgreSQL aislado, 76 pruebas frontend, typecheck, build y `git diff --check`. Chrome verificó la alineación y el historial desplegado con nombre e ID a 1920 × 1080 y 1366 × 768 al 100 %. Las capturas están en `ADM-01-C1-cierre` dentro de la carpeta de visualizaciones.

- Pasaron 741 pruebas backend con el ejecutor seguro y PostgreSQL aislado en revisión `20261217_0037`. Incluyeron el primer valor, la previsualización sin escritura, el cambio dentro del ejercicio, la fecha futura, el rollback ante fallo después del cierre, la exclusión de solapamientos, la concurrencia, los permisos, la auditoría, el bloqueo por liquidación afectada y la conservación de su referencia. También pasó la regresión de disposiciones FC. El fixture de regularización de expedientes que necesitaba dos casos simultáneos ya no crea vigencias irrelevantes y superpuestas.
- Chrome a 1920 × 1080 y 1366 × 768, escala 100 %, con API y PostgreSQL aislados. Se comprobó el valor vigente, se abrió una vista previa calculada en el servidor y se canceló conservando los datos ingresados. Capturas en la carpeta de visualizaciones `ADM-01-C1`.
- La regresión de Administración con API simulada verificó la navegación y los cuatro roles. Pasaron las 76 pruebas frontend, typecheck y build. El build conserva los avisos conocidos de `lucide-react`.
- Tras DF-ADM-02 volvieron a pasar las 741 pruebas backend, las 76 frontend, typecheck, build y `git diff --check`. PostgreSQL verificó la copia de los límites, su inclusividad y la normativa al cambiar el valor, y el nuevo equivalente monetario. Chrome comprobó el formulario de cuatro datos y la cancelación de la vista previa con el backend real. Las capturas actualizadas están en la carpeta de visualizaciones `ADM-01-C1-DF02`.
