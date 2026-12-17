# PRE-01-B2.1-D · Validación final del maestro de proveedores

## Evidencia funcional del 17/12/2026

El operador aprobó los controles de PRE-01-B2.1-B, incluida la presentación de la hora argentina del historial, y el flujo de importación de PRE-01-B2.1-C.

| Control | Resultado informado por el operador |
| --- | --- |
| Primera importación del CSV original | 25 proveedores nuevos e incorporados. Cero omitidos, observaciones, inválidos y duplicados. El catálogo se actualizó inmediatamente. |
| Segunda revisión del mismo archivo | Cero nuevos y 25 existentes sin diferencias. Cero discrepancias, inactivos, inválidos y duplicados. El botón de confirmación quedó deshabilitado. |
| Selector contractual | Selección de un proveedor importado desde el alta manual de expediente de Fondo Compensador y recuperación del CUIT del padrón. El expediente no se guardó. |

## Comprobación técnica

En `sigdst_fc03_fresh_test` y con la revisión `20261217_0033`, los 25 CUIT conciliaron con la fuente privada, con razón social coincidente, estado activo y UUID distintos. Se verificó una sola actuación de alta por proveedor con fecha, responsable, origen SICOINCE y huella del lote. El padrón importado no registró actuaciones adicionales tras la segunda revisión. El catálogo conserva los tres proveedores de ejemplo preexistentes. Las consultas en solo lectura devolvieron el mismo resultado antes y después del reinicio exclusivo del backend.

El padrón privado sigue fuera de Git. Este documento registra cantidades y controles. DI-001 establece una base institucional nueva, sin actuaciones previas. Los ejemplos actuales son descartables y la carga institucional de datos maestros será controlada.

## Reproducción de las verificaciones

Desde `backend`, configurar el [ejecutor seguro](SEGURIDAD_PRUEBAS_POSTGRESQL.md), disponer de la revisión `20261217_0033` en `sigdst_fc03_upgrade_test` y establecer `SIGD_ST_RUN_PG_INTEGRATION=1`. Ejecutar `python scripts/run_tests_safe.py tests.test_maestro_proveedor_institucional tests.test_proveedor_api tests.test_proveedor_dominio tests.test_proveedor_persistencia tests.test_proveedor_service`. Las pruebas generan datos sintéticos.

Desde `frontend`, instalar con `npm ci` y ejecutar `node --test --test-name-pattern=B21-I01 tests/designSystem.test.mjs`, `npm run typecheck` y `npm run build`. Con Vite y Playwright disponibles, ejecutar `node tests/importacionProveedores.browser.cjs`. El escenario de navegador usa respuestas sintéticas, sin consultar el padrón institucional. Para indicar la URL o una instalación externa de Playwright y Chrome se pueden usar `PRE01_FRONTEND_URL`, `PRE01_PLAYWRIGHT_MODULE` y `PRE01_BROWSER_PATH`.

## Pendientes de PRE-01-B4

| Área | Mejoras diferidas |
| --- | --- |
| Historial de proveedores | Modal más ancho, sin desplazamiento horizontal en las resoluciones objetivo. Botón de cierre visible. Acciones consistentes con el maestro de establecimientos. Usar «Desactivar» y «Reactivar». |
| Importador CSV | Indicadores horizontales compactos. Encabezado y acciones de cierre y confirmación siempre visibles. Selector de archivo integrado al diseño institucional. CUIT con formato `XX-XXXXXXXX-X`. |
| Catálogo de proveedores | Contador de registros totales y filtrados, paginación y acciones consistentes con establecimientos. |
| Alta manual de expedientes FC | Aprovechar el ancho de pantalla, evitar el desplazamiento horizontal de la tabla contractual, mostrar razones sociales completas y reducir desplazamientos verticales. Aplicar los criterios panorámicos de SIGD-ST y verificar 1920 × 1080 y 1366 × 768 con zoom al 100 %. |
| Administración | Organizar los maestros mediante pestañas para reducir desplazamientos verticales. |
