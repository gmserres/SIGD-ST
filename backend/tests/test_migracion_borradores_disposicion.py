import importlib.util
from io import StringIO
from pathlib import Path
import unittest

from alembic.migration import MigrationContext
from alembic.operations import Operations


class MigracionBorradoresDisposicionTest(unittest.TestCase):
    def test_upgrade_aditivo_conserva_tablas_y_datos_anteriores(self):
        ruta = (
            Path(__file__).resolve().parents[1]
            / "migrations" / "versions" / "20261209_0027_borradores_disposicion.py"
        )
        spec = importlib.util.spec_from_file_location("migracion_borradores_e5", ruta)
        migracion = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migracion)
        self.assertEqual(migracion.down_revision, "20261201_0026")
        salida = StringIO()
        contexto = MigrationContext.configure(
            dialect_name="postgresql", opts={"as_sql": True, "output_buffer": salida},
        )
        with Operations.context(contexto):
            migracion.upgrade()
        sql = salida.getvalue()
        self.assertTrue(sql.startswith("CREATE TABLE borradores_disposicion"))
        self.assertEqual(sql.count(";"), 1)
        self.assertIn("UNIQUE (documento_secuencia)", sql)
        for referencia in ("expedientes (id)", "documentos (secuencia)", "usuarios (id)"):
            self.assertIn(f"REFERENCES {referencia} ON DELETE RESTRICT", sql)
