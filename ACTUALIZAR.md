# Actualización local y pruebas — FIX FC 03

Estas instrucciones son para validación local. No autorizan despliegue, cambio de rama, publicación ni intervención de una base operativa.

## Estado de la versión

La implementación FC03 requiere las migraciones Alembic `20261126_0023`, `20261130_0024`, `20261130_0025` y `20261201_0026`. Para las pruebas con escrituras, el único destino permitido es `sigdst_fc03_upgrade_test`, mediante el rol `sigdst_fc03_test` y `backend/.env.test`. La base `sigdst_fc03_fresh_test` conserva FC03-A y sólo se admite en consultas de lectura. `sigdst` está prohibida para pruebas y validaciones de este bloque.

## Regresión backend

Usar Python 3.12 del entorno virtual y el ejecutor seguro; no invocar `unittest` directamente para la suite ni tomar el URL de `backend/.env`:

```powershell
Set-Location backend
$env:SIGD_ST_RUN_PG_INTEGRATION = '1'
try {
    .\.venv-py312\Scripts\python.exe scripts\run_tests_safe.py
} finally {
    Remove-Item Env:SIGD_ST_RUN_PG_INTEGRATION -ErrorAction SilentlyContinue
}
Set-Location ..
```

El ejecutor activa modo de prueba y valida base, host, rol y URL antes de importar la suite. Si falla una comprobación, detenerse; no sustituir el destino ni editar `.env.test` para apuntar a otra base.

## Regresión frontend

Desde `frontend` ejecutar `npm run typecheck`, `npm test` y `npm run build`. Al final, desde la raíz, ejecutar `git diff --check`.

## Migraciones e instalación institucional

Las verificaciones de esta consolidación cubren el esquema aislado hasta `20261201_0026`; no son un procedimiento de despliegue. Una instalación institucional requiere un plan independiente aprobado, respaldo restaurable de base y documentos, inventario del almacenamiento, revisión de permisos y una ventana coordinada con administración de PostgreSQL. No ejecutar `alembic upgrade` contra `.env`, producción ni una base cuyo `current_database()` no se haya comprobado.

El esquema no infiere contratos históricos desde OP. La guía de las funcionalidades y salvedades está en [`docs/CONSOLIDACION_INTERMEDIA_FC03.md`](docs/CONSOLIDACION_INTERMEDIA_FC03.md), y el protocolo de pruebas de PostgreSQL en [`docs/SEGURIDAD_PRUEBAS_POSTGRESQL.md`](docs/SEGURIDAD_PRUEBAS_POSTGRESQL.md).

## Servicios locales aislados

La instancia de validación funcional usa frontend `http://127.0.0.1:5174` y Swagger `http://127.0.0.1:8001/docs`, con backend forzado a `sigdst_fc03_fresh_test`. Los servicios habituales de `5173` y `8000` son independientes y no forman parte de las pruebas de este bloque.
