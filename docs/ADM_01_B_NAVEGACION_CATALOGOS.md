# ADM-01-B · Navegación, parámetros y catálogos

Implementación en `codex/adm-01`, sobre `06b9b9611f191f10d9fe11c337c2f3c58ac6ac39`. ADM-01-B cerrada con conformidad visual y de navegación de Secretaría Técnica. La parte de OBS-05 correspondiente a la Unidad de Contratación se cerró en ADM-01-C1. La integración queda reservada para ADM-01-E. [Cierre de ADM-01-C1](ADM_01_C1_UNIDAD_CONTRATACION.md)

## Cambios

- Administración muestra cuatro tarjetas y abre una sección por vez. El encabezado identifica la sección activa y ofrece volver a las tarjetas. El regreso desde otro módulo conserva la sección y los filtros durante la sesión.
- Parámetros institucionales abre en consulta. Administrador y Secretaría Técnica pueden editar con motivo y consultar el historial existente. Se conserva el mismo endpoint de guardado y auditoría.
- Catálogos despliega un listado por vez. Administrador puede alternar entre Establecimientos y Proveedores. Los demás roles conservan su acceso anterior a Proveedores y las acciones de gestión solo aparecen para los roles habilitados.
- Fondos muestra la disponibilidad del catálogo existente. La UC conserva la consulta temporal, las vigencias, los rangos y el historial. Usuarios y plantillas informa la disponibilidad actual sin ofrecer operaciones pendientes de desarrollo.
- Al salir con cambios pendientes en parámetros o UC se advierte al operador. Los valores quedan en la sesión si decide continuar. El descarte explícito de parámetros y el cierre de sesión tienen confirmaciones propias.

Las rutas y contratos de backend se reutilizan. La revisión Alembic del código sigue en `20261217_0036`. Los maestros de autoridades y resultados, la administración de fondos y cuentas contables y la gestión de usuarios y plantillas quedan diferidos. N-01 sigue abierta y DI-001 vigente.

## Evidencia técnica

### Revisión manual V01–V06 y ajustes finales

El operador verificó las cuatro entradas, la separación de parámetros y UC, la consulta y edición institucional, el historial vacío y la selección de un catálogo por vez. Confirmó la conservación del filtro Activos de Proveedores al alternar con Establecimientos. En la revisión final aprobó las cuatro pantallas corregidas y verificó manualmente OBS-01 a OBS-04. La revisión manual se limitó a interfaz y navegación. El operador no ejecutó guardados de parámetros ni importaciones.

| Observación | Resolución |
| --- | --- |
| OBS-01 | «Consultar historial de configuración» usa el estilo secundario y comparte fila con Editar o con Cancelar y Guardar. La consulta del historial no envía el formulario. |
| OBS-02 | «Ejercicio vigente» queda encima del campo de ancho compacto. Se conservan las validaciones. |
| OBS-03 | Proveedores conserva su título y descripción funcional. Se retiró la leyenda técnica. |
| OBS-04 | Ambos catálogos usan la misma fila de acciones, con alta primaria azul e importación secundaria de igual altura. Establecimientos abre la importación desde su encabezado y conserva la validación, la vista previa y la confirmación existentes. Este es el criterio de referencia para futuras acciones de Administración. |
| OBS-05 | Diferida a ADM-01-C. Comprende pestañas de Fondos y UC, valor vigente visible, consulta por fecha compacta e historial de valores y vigencias. El comando se denominará «Nuevo valor de la UC». Los cuatro datos principales serán normativa, valor, fecha desde y organismo emisor. |
| OBS-06 | Descartada por el operador. El recorte lateral correspondía a la captura de pantalla. |

### Pruebas automatizadas

- Frontend: 76 pruebas aprobadas, typecheck y build correctos. El build conserva los avisos conocidos de `lucide-react`.
- Chrome con respuestas de API sintéticas: `administracionAdm01B.browser.cjs`, `establecimientos.browser.cjs` e `importacionProveedores.browser.cjs` aprobadas. Se comprobó la separación de vistas, cuatro roles, edición con motivo e historial, advertencia y retorno al borrador de parámetros, filtros, importaciones y consulta UC por fecha.
- Estas pruebas verifican las solicitudes del frontend y su comportamiento con las respuestas simuladas. La comprobación con PostgreSQL correspondió a la instalación aislada y a la lectura autenticada de parámetros.
- Tras los ajustes se generaron nuevas capturas de las seis vistas y del formulario de edición a 1920 × 1080 y 1366 × 768, con escala de navegador 100 %. Los archivos de la revisión final están en la carpeta de visualizaciones `ADM-01-B-final`, fuera del repositorio.

## Entorno manual aislado

Frontend en `http://127.0.0.1:5173`, backend en `http://127.0.0.1:8015` y PostgreSQL en loopback, puerto 55451. La base nueva `sigdst_adm01b_validation` se inicializó hasta `20261217_0036`. Se comprobaron HTTP 200 en ambos servicios, inicio de sesión con Administrador sintético, consulta autenticada de parámetros y CORS desde el frontend. Los catálogos quedan disponibles para cargar ejemplos durante la revisión.

Para reproducir las pruebas de navegador, levantar Vite y ejecutar los tres scripts CJS con Node y Playwright. Las variables `PRE01_FRONTEND_URL`, `PRE01_PLAYWRIGHT_MODULE` y `PRE01_BROWSER_PATH` permiten indicar las instalaciones locales. `ADM01_CAPTURAS` indica una carpeta existente para exportar las capturas.
