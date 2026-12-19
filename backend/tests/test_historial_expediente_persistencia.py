import unittest
from datetime import date, datetime, timedelta
from types import SimpleNamespace

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.actor_context import (
    establecer_actor,
    finalizar_contexto_actor,
    iniciar_contexto_actor,
)
from app.domain.estados import EstadoExpediente
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.infrastructure.database.repositories.historial_expediente_postgres_repository import (
    PostgresHistorialExpedienteRepository,
)
from app.services.historial import HistorialService


class HistorialExpedientePersistenciaTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite+pysqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.factory = sessionmaker(bind=self.engine, expire_on_commit=False)
        with self.factory() as session:
            session.add(ExpedienteModel(
                id="EXP-1", numero_interno="033-1/2026", numero_gdeba=None,
                solicitud_intervencion_id=None, decision_administrativa_id=None,
                configuracion_uc_id=None, id_suna="999001",
                tipo_tramite="FONDO_COMPENSADOR",
                estado=EstadoExpediente.PENDIENTE_VALIDACION.value,
                establecimiento="EP de prueba", objeto="Objeto ficticio",
                numero_disposicion=None, creado=datetime(2026, 1, 1, 9),
            ))
            session.add(UsuarioModel(
                id="user-secretario", nombre="Secretario Técnico de Prueba",
                email="secretario@example.invalid", rol="SECRETARIO_TECNICO",
                password_hash="hash", activo=True,
                creado_en=datetime(2026, 1, 1), actualizado_en=datetime(2026, 1, 1),
            ))
            session.commit()
        self.repository = PostgresHistorialExpedienteRepository(self.factory)

    def tearDown(self):
        self.engine.dispose()

    def test_actor_autenticado_y_detalles_se_conservan_tras_nuevo_servicio(self):
        servicio = HistorialService()
        servicio.configurar_persistencia(self.repository)
        token = iniciar_contexto_actor()
        try:
            establecer_actor(SimpleNamespace(
                id="user-secretario", nombre="Secretario Técnico de Prueba"
            ))
            evento = servicio.registrar(
                "EXP-1", "OP_INVALIDADA", usuario="identidad manipulada",
                entidad_tipo="DOCUMENTO", entidad_id="DOC-000001",
                documento_op_id="DOC-000001", fecha_administrativa=date(2026, 1, 2),
                motivo="Documento duplicado de prueba.",
            )
        finally:
            finalizar_contexto_actor(token)

        servicio_reiniciado = HistorialService()
        servicio_reiniciado.configurar_persistencia(self.repository)
        recuperado = servicio_reiniciado.listar_por_expediente("EXP-1")

        self.assertEqual(len(recuperado), 1)
        self.assertEqual(recuperado[0].id, evento.id)
        self.assertEqual(recuperado[0].usuario_id, "user-secretario")
        self.assertEqual(recuperado[0].usuario, "Secretario Técnico de Prueba")
        self.assertEqual(recuperado[0].fecha_administrativa, date(2026, 1, 2))
        self.assertEqual(recuperado[0].documento_op_id, "DOC-000001")
        self.assertEqual(recuperado[0].motivo, "Documento duplicado de prueba.")
        self.assertEqual(recuperado[0].fecha.utcoffset(), timedelta(0))


if __name__ == "__main__":
    unittest.main()
