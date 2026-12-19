# Ejecución segura de pruebas PostgreSQL

Para preparar un entorno backend limpio con Python 3.12, instalar `backend/requirements-test.txt`. Incluye HTTPX para TestClient, ReportLab para los PDF sintéticos de B22 y los datos de zona horaria utilizados en Windows.

## Destino permitido

Las pruebas backend sólo admiten PostgreSQL local con el rol `sigdst_fc03_test` y la base `sigdst_fc03_upgrade_test`. Esta base está reservada a pruebas con escrituras y es independiente de `sigdst_fc03_fresh_test`, que conserva FC03-A. La base operativa `sigdst` y `sigdst_fc03_fresh_test` se rechazan como destino de la suite.

El URL se obtiene exclusivamente de `SIGD_ST_TEST_DATABASE_URL` o del archivo local `backend/.env.test`. En modo de pruebas no se carga `backend/.env`; la configuración operativa `SIGD_ST_DATABASE_URL` no es un fallback. `.env.test` está excluido de Git. Nunca guardar credenciales en el archivo `.env.test.example` ni en el repositorio.

## Preparación

1. Solicitar al administrador de PostgreSQL el rol `sigdst_fc03_test`, sin privilegios de superusuario, creación de roles ni creación de bases.
2. Dar a ese rol acceso sólo a `sigdst_fc03_upgrade_test`, con los permisos necesarios para ejecutar los fixtures y migraciones de prueba.
3. Configurar PostgreSQL para rechazar conexiones de `sigdst_fc03_test` a `sigdst` (por ejemplo, reglas `pg_hba.conf` específicas para ese rol y base, antes de las reglas generales). La restricción de `CONNECT` por sí sola puede no bastar mientras `PUBLIC` conserve ese permiso.
4. Copiar `backend/.env.test.example` a `backend/.env.test` y completar el URL con la contraseña exclusiva del rol de pruebas.

El código vuelve a validar base, host, usuario y URL autorizados antes de crear un motor. La validación no consulta el servidor ni intenta conectarse. El rechazo a `sigdst` es anterior a `create_engine`; Alembic valida el destino antes de `engine_from_config` y nunca toma el URL de `.env` para una migración.

## Comandos

Desde `backend` con Python 3.12:

```powershell
.\.venv-py312\Scripts\python.exe scripts\run_tests_safe.py
```

El ejecutor activa el modo de prueba, carga sólo `.env.test`, requiere el destino de escritura autorizado y recién entonces descubre la suite. Si la configuración falta o no coincide, termina antes de importar los casos de prueba.

Los tres casos de integración PostgreSQL de historial son opt-in. Para ejecutarlos con la misma barrera:

```powershell
$env:SIGD_ST_RUN_PG_INTEGRATION = '1'
.\.venv-py312\Scripts\python.exe scripts\run_tests_safe.py tests.test_historial_atomicidad_postgres
Remove-Item Env:SIGD_ST_RUN_PG_INTEGRATION
```

Para una migración de prueba, exportar explícitamente el modo y configurar el mismo URL de prueba antes de ejecutar Alembic:

```powershell
$env:SIGD_ST_TEST_MODE = '1'
.\.venv-py312\Scripts\python.exe -m alembic upgrade head
Remove-Item Env:SIGD_ST_TEST_MODE
```

Alembic también exige una URL exportada al inicio del proceso. En modo de prueba sólo puede resolverla desde `SIGD_ST_TEST_DATABASE_URL`; la configuración `.env` operativa no se usa.

## Estado de este entorno

En el entorno local de validación está configurado el rol exclusivo `sigdst_fc03_test`, las reglas del servidor limitan sus conexiones a `sigdst_fc03_upgrade_test` y `backend/.env.test` apunta a esa base. Las pruebas con escritura se ejecutan con ese usuario/base; no usar este permiso desde otros entornos sin verificar nuevamente sus catálogos y reglas `pg_hba.conf`.

La base funcional `sigdst_fc03_fresh_test`, que conserva FC03-A, no es destino del ejecutor ni debe usarse para fixtures de escritura. `sigdst` está prohibida. Para las verificaciones integrales de FC03, activar explícitamente `SIGD_ST_RUN_PG_INTEGRATION=1` al invocar `run_tests_safe.py`; los módulos opt-in verifican `current_database()`, `current_user` y Alembic `20261201_0026` antes de modificar sus fixtures ficticios.

No se deben compartir ni versionar las credenciales locales de `.env.test`. El ejecutor falla cerrado si falta la configuración o no coincide la base, host, rol y URL permitidos.
