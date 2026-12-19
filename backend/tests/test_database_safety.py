"""The database safety barrier must reject unsafe targets before engine creation."""
import os
import unittest
from unittest.mock import patch

from app.core.database_safety import (
    DatabaseSafetyError,
    validate_database_engine_target,
    validate_migration_target,
)
from app.core.settings import get_database_url
from app.infrastructure.database import session as database_session


TEST_URL = (
    "postgresql+psycopg://sigdst_fc03_test:fake_password@127.0.0.1:5432/"
    "sigdst_fc03_upgrade_test"
)
OPERATIONAL_URL = (
    "postgresql+psycopg://operational_user:fake_password@127.0.0.1:5432/sigdst"
)


class DatabaseSafetyTest(unittest.TestCase):
    def test_usa_solo_la_configuracion_explicita_de_pruebas(self):
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": TEST_URL,
            "SIGD_ST_DATABASE_URL": OPERATIONAL_URL,
        }):
            self.assertEqual(get_database_url(), TEST_URL)

    def test_falla_cerrado_si_falta_la_url_de_pruebas(self):
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": "",
            "SIGD_ST_DATABASE_URL": OPERATIONAL_URL,
        }):
            with patch.object(database_session, "create_engine") as create_engine:
                with self.assertRaises(DatabaseSafetyError):
                    get_database_url()
                with self.assertRaises(DatabaseSafetyError):
                    database_session.crear_motor()
                create_engine.assert_not_called()

    def test_rechaza_sigdst_antes_de_invocar_create_engine(self):
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": TEST_URL,
            "SIGD_ST_DATABASE_URL": OPERATIONAL_URL,
        }), patch.object(database_session, "create_engine") as create_engine:
            with self.assertRaisesRegex(DatabaseSafetyError, "sigdst está prohibido"):
                database_session.crear_motor(OPERATIONAL_URL)

            create_engine.assert_not_called()

    def test_no_permite_la_base_que_conserva_fc03_a_como_destino_de_suite(self):
        fresh_url = TEST_URL.replace(
            "sigdst_fc03_upgrade_test", "sigdst_fc03_fresh_test"
        )
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": fresh_url,
        }):
            with self.assertRaises(DatabaseSafetyError):
                get_database_url()

    def test_requiere_el_rol_postgres_exclusivo_de_pruebas(self):
        administrative_url = TEST_URL.replace("sigdst_fc03_test", "postgres")
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": administrative_url,
        }), patch.object(database_session, "create_engine") as create_engine:
            with self.assertRaisesRegex(DatabaseSafetyError, "rol PostgreSQL exclusivo"):
                database_session.crear_motor(administrative_url)

            create_engine.assert_not_called()

    def test_rechaza_sigdst_como_destino_de_migracion_sin_opt_in_operativo(self):
        with patch.dict(os.environ, {
            "SIGD_ST_TEST_MODE": "1",
            "SIGD_ST_TEST_DATABASE_URL": TEST_URL,
        }), patch("app.core.database_safety.is_test_process", return_value=False):
            with self.assertRaisesRegex(DatabaseSafetyError, "Migración a sigdst rechazada"):
                validate_migration_target(OPERATIONAL_URL)

    def test_no_permite_abrir_la_base_de_pruebas_fuera_del_modo_de_pruebas(self):
        with patch("app.core.database_safety.is_test_process", return_value=False):
            with self.assertRaisesRegex(DatabaseSafetyError, "sólo puede abrirse"):
                validate_database_engine_target(TEST_URL)

    def test_migracion_a_base_de_pruebas_exige_modo_explicito(self):
        with patch("app.core.database_safety.is_test_process", return_value=False):
            with self.assertRaisesRegex(DatabaseSafetyError, "SIGD_ST_TEST_MODE=1"):
                validate_migration_target(TEST_URL)


if __name__ == "__main__":
    unittest.main()
