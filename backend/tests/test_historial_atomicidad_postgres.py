"""Pruebas PostgreSQL explícitas; sólo se activan contra la base aislada."""
import os
import unittest
from datetime import datetime
from uuid import uuid4

from sqlalchemy import select, update, func
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.engine import make_url

from app.domain.estados import EstadoExpediente
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.historial_expediente_model import HistorialExpedienteModel
from app.infrastructure.database.persistence.historial_transaccional import registrar_hooks_historial_transaccional
from app.infrastructure.database.session import crear_motor


HABILITAR = os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1"


@unittest.skipUnless(HABILITAR, "requiere habilitación explícita y conexión PostgreSQL de prueba")
class HistorialAtomicidadPostgresTest(unittest.TestCase):
    def setUp(self):
        url = make_url(os.environ["SIGD_ST_TEST_DATABASE_URL"])
        self.assertEqual(url.database, "sigdst_fc03_upgrade_test")
        self.engine = crear_motor(url, escrituras_de_prueba=True)
        with self.engine.connect() as connection:
            self.assertEqual(connection.exec_driver_sql("select current_database()").scalar_one(), "sigdst_fc03_upgrade_test")
            self.assertEqual(connection.exec_driver_sql("select version_num from alembic_version").scalar_one(), "20261209_0027")
        self.factory = sessionmaker(bind=self.engine, expire_on_commit=False)
        registrar_hooks_historial_transaccional()

    def tearDown(self):
        self.engine.dispose()

    def _expediente(self, expediente_id):
        return ExpedienteModel(
            id=expediente_id,
            numero_interno=expediente_id,
            numero_gdeba=None,
            solicitud_intervencion_id=None,
            decision_administrativa_id=None,
            configuracion_uc_id=None,
            id_suna=None,
            tipo_tramite="FONDO_COMPENSADOR",
            estado=EstadoExpediente.PENDIENTE_VALIDACION.value,
            establecimiento="EP ficticia E2.1",
            objeto="Fixture transaccional, sin valor administrativo",
            numero_disposicion=None,
            creado=datetime(2026, 12, 1, 10),
        )

    def test_evento_se_guarda_en_la_transaccion_y_se_revierte_con_el_origen(self):
        expediente_id = "E21-" + uuid4().hex[:24]
        with self.factory() as session:
            session.add(self._expediente(expediente_id))
            session.flush()
            count = session.scalar(
                select(func.count()).select_from(HistorialExpedienteModel).where(
                    HistorialExpedienteModel.expediente_id == expediente_id,
                    HistorialExpedienteModel.accion == "EXPEDIENTE_CREADO",
                )
            )
            self.assertEqual(count, 1)
            session.rollback()

        with self.factory() as session:
            self.assertIsNone(session.scalar(
                select(ExpedienteModel).where(ExpedienteModel.id == expediente_id)
            ))
            count = session.scalar(
                select(func.count()).select_from(HistorialExpedienteModel).where(
                    HistorialExpedienteModel.expediente_id == expediente_id
                )
            )
            self.assertEqual(count, 0)

    def test_base_rechaza_edicion_del_historial_y_revierte_el_origen(self):
        expediente_id = "E21-" + uuid4().hex[:24]
        with self.factory() as session:
            session.add(self._expediente(expediente_id))
            session.flush()
            evento_id = session.scalar(
                select(HistorialExpedienteModel.id).where(
                    HistorialExpedienteModel.expediente_id == expediente_id
                )
            )
            with self.assertRaises(DBAPIError):
                session.execute(
                    update(HistorialExpedienteModel)
                    .where(HistorialExpedienteModel.id == evento_id)
                    .values(detalle="alteración no permitida")
                )
            session.rollback()

        with self.factory() as session:
            self.assertIsNone(session.scalar(
                select(ExpedienteModel).where(ExpedienteModel.id == expediente_id)
            ))
            self.assertIsNone(session.get(HistorialExpedienteModel, evento_id))

    def test_base_rechaza_eliminacion_del_historial(self):
        expediente_id = "E21-" + uuid4().hex[:24]
        with self.factory() as session:
            session.add(self._expediente(expediente_id))
            session.flush()
            evento_id = session.scalar(
                select(HistorialExpedienteModel.id).where(
                    HistorialExpedienteModel.expediente_id == expediente_id
                )
            )
            with self.assertRaises(DBAPIError):
                session.execute(
                    HistorialExpedienteModel.__table__.delete().where(
                        HistorialExpedienteModel.id == evento_id
                    )
                )
            session.rollback()

        with self.factory() as session:
            self.assertIsNone(session.scalar(
                select(ExpedienteModel).where(ExpedienteModel.id == expediente_id)
            ))
            self.assertIsNone(session.get(HistorialExpedienteModel, evento_id))


if __name__ == "__main__":
    unittest.main()
