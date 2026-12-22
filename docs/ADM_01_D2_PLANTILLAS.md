# ADM-01-D2 · Catálogo de plantillas documentales

Implementación sobre `248ade5847c2ef1b1760839f34cf4fe9df6a24fd` en `codex/adm-01`. **ADM-01-D2 cerrada con conformidad funcional y visual definitiva de Secretaría Técnica el 22/12/2026.** Se aprobó el alcance de DF-ADM-13 a DF-ADM-17. La consulta está habilitada para Administrador y Secretaría Técnica. Usuarios conserva su acceso exclusivo de Administrador.

| Recurso en `storage/templates` | Uso comprobado | Versión disponible |
| --- | --- | --- |
| `disposicion_fc_v2026.md` | Modelo textual activo del borrador FC. | «Disposición FC 2026.2», etiqueta existente del motor. |
| `disposicion_fc_presentacion.docx` | Modelo Word activo de presentación. | Sin versión funcional propia registrada. |
| `DISPOSICION_OFICIAL_FC_2026_BASE.docx` | Maestro institucional de referencia del diseño. | Sin metadatos administrativos de vigencia. |

Los casos de uno o varios comprobantes y establecimientos se resuelven con variables y ramas de un mismo modelo. El catálogo presenta una disposición FC con dos recursos activos, y usa sus nombres de archivo como identificadores. Los recursos se versionan en Git. Una versión funcional del recurso Word y las fechas de vigencia requerirían una fuente administrativa aprobada.

El endpoint `GET /catalogos/plantillas-documentales` reutiliza la autorización de Administrador y Secretaría Técnica. Comparte las rutas y la versión con el generador, e informa recursos incompletos cuando falta alguno. La vista presenta los metadatos como texto y mantiene el alcance de solo consulta. Alembic permanece en `20261217_0038`.

Se conservaron los archivos, las variables, la redacción y las reglas documentales. El borrador conserva su huella de origen y la emisión persiste el texto y el Word. La regresión verifica que la descarga histórica devuelve los mismos bytes aunque se simule un cambio de los recursos del catálogo, sin invocar el generador. Formalización y archivo mantienen su circuito.

[Referencias compartidas](../backend/app/core/plantillas_documentales.py) · [API](../backend/app/api/catalogos.py) · [Vista](../frontend/src/components/PlantillasDocumentales.tsx) · [Prueba de catálogo y permisos](../backend/tests/test_catalogo_plantillas_documentales.py) · [Regresión de archivos emitidos](../backend/tests/test_archivos_protegidos.py)

## Validación manual

Se aprobaron V01, presentación del catálogo, y V02, metadatos y restricciones. V03, permisos de consulta, y V04, regresión de Usuarios, se aprobaron mediante evidencia técnica. OBS-01 quedó resuelta y aprobada tras la revisión visual manual de ambas pestañas.

**OBS-01.** Secretaría Técnica aprobó el contenido y solicitó separar el catálogo del listado de Usuarios. El encabezado, el regreso y las tarjetas principales se conservan. Administrador abre en Usuarios y puede alternar con Plantillas documentales. Secretaría Técnica abre directamente el catálogo. Operador y Consulta reciben la indicación de permisos. Se mantienen el catálogo de solo consulta y los permisos de backend.

Abrir `http://127.0.0.1:5179` y seleccionar Administración → Usuarios y plantillas. Administrador y Secretaría Técnica pueden verificar la disposición FC, los recursos activos, su versión disponible y el formato DOCX. Operador y Consulta carecen de acceso. Las decisiones sobre descarga y reemplazo quedan diferidas.

## Resultados

- Antes de OBS-01 pasaron 747 pruebas backend con PostgreSQL aislado, incluida la inmutabilidad de los documentos emitidos, 76 frontend, typecheck, build y `git diff --check`. La revisión en la base aislada de regresión es `20261217_0038`. El build conserva los avisos de `lucide-react`.
- Chrome autenticado verificó el catálogo real de solo consulta a 1920 × 1080 y 1366 × 768 al 100 %. La regresión de navegación de Administración con API simulada pasó para los cuatro roles.
- Con OBS-01 resuelta, Chrome verificó la navegación entre pestañas, el contenido exclusivo, la vista directa de Secretaría Técnica y la restricción de Operador y Consulta en ambas resoluciones. La regresión de Usuarios que estaba pendiente pasó contra el entorno aislado. Pasaron nuevamente las 76 pruebas frontend, typecheck, build y `git diff --check`. Las capturas de navegación con API simulada están en la carpeta de visualizaciones `ADM-01-D2-OBS01`.

[Captura a 1920 × 1080](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-D2/plantillas-1920x1080.png) · [Captura a 1366 × 768](/C:/Users/Usuario/.codex/visualizations/2026/12/09/01a25b32-6cbd-76f1-b024-8cdd32420fd7/ADM-01-D2/plantillas-1366x768.png)

DI-001 permanece vigente, N-01 sigue abierta y ADM-01-E queda pendiente de instrucción.
