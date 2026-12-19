"""Fail-closed database target validation for automated tests and migrations."""
from __future__ import annotations

import os
import sys
from sqlalchemy.engine import URL, make_url


TEST_DATABASE_URL_ENV = "SIGD_ST_TEST_DATABASE_URL"
TEST_DATABASES_ALLOWED = frozenset({"sigdst_fc03_upgrade_test"})
TEST_DATABASES_WRITABLE = frozenset({"sigdst_fc03_upgrade_test"})
TEST_DATABASE_ROLE = "sigdst_fc03_test"
_LOOPBACK_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


class DatabaseSafetyError(RuntimeError):
    """Raised before engine creation when a database target is unsafe."""


def is_test_process() -> bool:
    """Detect common Python test runners before application modules initialize."""
    if os.getenv("SIGD_ST_TEST_MODE") == "1":
        return True
    return any(name in sys.modules for name in ("unittest", "pytest"))


def validate_test_database_url(
    value: str | URL | None,
    *,
    require_writable_database: bool = False,
) -> URL:
    """Validate an explicit loopback test URL without opening a connection."""
    if value is None or (isinstance(value, str) and not value.strip()):
        raise DatabaseSafetyError(
            f"{TEST_DATABASE_URL_ENV} es obligatorio en modo de pruebas."
        )
    try:
        parsed = make_url(value)
    except Exception as exc:
        raise DatabaseSafetyError(
            f"{TEST_DATABASE_URL_ENV} no contiene una URL válida."
        ) from exc

    database = parsed.database
    if database == "sigdst":
        raise DatabaseSafetyError(
            "El destino sigdst está prohibido para pruebas; no se creó ningún motor."
        )
    if database not in TEST_DATABASES_ALLOWED:
        raise DatabaseSafetyError(
            "La base no está en la lista explícita de bases SIGD-ST de prueba autorizadas."
        )
    if (parsed.host or "").lower() not in _LOOPBACK_HOSTS:
        raise DatabaseSafetyError(
            "Las pruebas sólo pueden conectarse a PostgreSQL local."
        )
    if parsed.username != TEST_DATABASE_ROLE:
        raise DatabaseSafetyError(
            f"Las pruebas requieren el rol PostgreSQL exclusivo {TEST_DATABASE_ROLE}."
        )
    if require_writable_database and database not in TEST_DATABASES_WRITABLE:
        raise DatabaseSafetyError(
            "Las pruebas con escrituras requieren sigdst_fc03_upgrade_test, separado de FC03-A."
        )
    if not parsed.drivername.startswith("postgresql"):
        raise DatabaseSafetyError(
            "La URL de pruebas debe identificar PostgreSQL."
        )
    return parsed


def validate_database_engine_target(
    value: str | URL,
    *,
    require_writable_test_database: bool = False,
) -> str | URL:
    """In test processes, allow only the exact explicitly authorized URL."""
    if not is_test_process():
        parsed = make_url(value)
        if parsed.database in TEST_DATABASES_ALLOWED:
            raise DatabaseSafetyError(
                "Una base SIGD-ST de prueba sólo puede abrirse en modo de pruebas."
            )
        return value

    configured = validate_test_database_url(
        os.getenv(TEST_DATABASE_URL_ENV),
        require_writable_database=require_writable_test_database,
    )
    candidate = validate_test_database_url(
        value,
        require_writable_database=require_writable_test_database,
    )
    if candidate.render_as_string(hide_password=False) != configured.render_as_string(
        hide_password=False
    ):
        raise DatabaseSafetyError(
            "El motor solicitado no coincide con SIGD_ST_TEST_DATABASE_URL; no se creó."
        )
    return candidate


def validate_migration_target(value: str | URL) -> str | URL:
    """Migrations fail closed on sigdst unless an explicit ops-only opt-in exists."""
    if is_test_process():
        return validate_database_engine_target(value)

    try:
        parsed = make_url(value)
    except Exception as exc:
        raise DatabaseSafetyError("La URL de migración no es válida.") from exc
    if parsed.database in TEST_DATABASES_ALLOWED:
        raise DatabaseSafetyError(
            "La migración a una base de pruebas requiere SIGD_ST_TEST_MODE=1."
        )
    if parsed.database == "sigdst" and os.getenv(
        "SIGD_ST_ALLOW_OPERATIONAL_MIGRATIONS"
    ) != "1":
        raise DatabaseSafetyError(
            "Migración a sigdst rechazada: requiere autorización operativa explícita."
        )
    return value
