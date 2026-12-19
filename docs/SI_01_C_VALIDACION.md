# SI-01-C · Consolidación definitiva

La extensión Captura SUNA 1.0.3 genera el respaldo original. SIGD-ST toma el ID de `SUNA_[ID].png` o de su variante `SUNA_[ID] (1).png`, asigna procedencia SUNA y registra la fecha de ingreso en hora argentina. La fecha de origen en SUNA es independiente. La captura conserva lo que SUNA presenta, incluido el truncamiento de comentarios extensos.

La migración `20261215_0028` agrega el respaldo original y el autor del alta a la solicitud. PostgreSQL guarda ambos en la misma transacción que la solicitud y garantiza la unicidad del ID SUNA por procedencia. Los expedientes derivados consultan el mismo respaldo a través de la solicitud de origen. La migración se detiene si encuentra IDs SUNA duplicados en registros anteriores. Esos casos requieren revisión administrativa antes de migrar.

## Validación del operador

El 15/12/2026 el operador aprobó la validación funcional y visual con una captura real de SUNA. El caso correspondió a la solicitud `SOL-2026-000004`, ID SUNA `67701966` y archivo `SUNA_67701966 (5).png`.

Se aprobaron el alta, la identificación automática del ID, el reconocimiento del sufijo y la numeración interna automática. También se verificaron la recuperación del respaldo, la búsqueda por ID SUNA, la prevención de duplicados, el visor documental, el modal de advertencia y la navegación a la solicitud existente.

## Verificaciones automatizadas

Se aplicó la migración en PostgreSQL aislado, en `sigdst_fc03_upgrade_test`. El ejecutor seguro aprobó 706 pruebas backend con integraciones PostgreSQL, incluidas la concurrencia de altas y la reversión ante un fallo de persistencia. Se verificó en Chrome el acceso al respaldo de un expediente sintético archivado después de reiniciar el backend aislado.

Pasaron 74 pruebas de frontend, typecheck, build y `git diff --check`. Los archivos de prueba usados en la validación quedaron fuera del commit de cierre. Tres pruebas PostgreSQL preexistentes conservan en Git su expectativa de revisión `20261209_0027`. Para repetir la suite sobre `20261215_0028` se requieren los ajustes de prueba locales.

## Pendientes para producción

- Revisar y resolver los IDs SUNA históricos duplicados antes de aplicar la migración.
- Disponer de un catálogo definitivo de establecimientos. El catálogo de validación se mantiene en memoria y el entorno aislado carga una escuela ficticia.

## Secuencia de validación

Usar una sesión autorizada y datos ficticios en el entorno de validación de SIGD-ST. El catálogo actual es en memoria y el entorno aislado carga una escuela ficticia al iniciar.

1. Abrir **Solicitudes de Intervención → Nueva Solicitud**. Seleccionar o arrastrar un PNG válido con un ID de prueba sin uso previo. Verificar la vista previa, el ID detectado, la procedencia SUNA y la fecha de ingreso a SIGD-ST.
2. Elegir la escuela del catálogo, completar solicitante, motivo y prioridad. Registrar. Buscar el ID en la bandeja, abrir la solicitud y comprobar que el historial identifique a la persona que realizó el alta.
3. Abrir el respaldo, descargarlo y comparar el archivo con el original. Volver a adjuntar el mismo ID con el sufijo de descarga de Chrome. Comprobar que la aplicación permite abrir la solicitud existente y bloquea el alta repetida.
4. Intentar incorporar un nombre inválido y un archivo que no sea PNG con un nombre válido. Comprobar el rechazo. Registrar una solicitud de otra procedencia mediante el procedimiento manual.
5. Desde una solicitud de prueba aprobada, utilizar el procedimiento habitual para derivar un expediente. Acceder al respaldo en **Resumen → Datos administrativos → Origen** y comprobar el acceso nuevamente después del archivo del expediente.

## Comprobación visual final

En `SOL-2026-000004` (ID SUNA `67701966`), abrir **Ver respaldo SUNA**. Verificar el ID y el nombre del archivo, usar **Reducir**, **Ampliar** y **Ajustar a ventana**, descargar el PNG y cerrar el visor. El encabezado y la posición de lectura deben conservarse. El expediente derivado usa el mismo visor.

Volver a adjuntar el PNG desde una solicitud nueva. El aviso **Solicitud SUNA ya registrada** permite consultar la solicitud existente. Al cerrarlo, el aviso al pie del archivo permanece visible y **Registrar solicitud** sigue deshabilitado. Volver a adjuntar el mismo archivo durante esa revisión no vuelve a abrir el modal. Si hay datos editados, se pide confirmación antes de descartarlos.

La regresión en Chrome al 100 % pasó a 1920 × 1080 y 1366 × 768. Comprobó las tres formas de cerrar el visor, la descarga byte por byte, el tamaño estable del encabezado y el bloqueo tras cerrar el aviso. También simuló una respuesta HTTP 409 para comprobar el aviso cuando el duplicado se detecta al registrar. Pasaron las 74 pruebas frontend, typecheck, build y `git diff --check`.
