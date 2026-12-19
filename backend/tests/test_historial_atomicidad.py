import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock

from app.core.actor_context import (
    finalizar_contexto_actor,
    iniciar_contexto_actor,
    registrar_evento_historial_transaccional,
)
from app.schemas.historial import HistorialRead
from app.services.historial import HistorialService


class HistorialAtomicidadUnitTest(unittest.TestCase):
    def test_reutiliza_el_evento_escrito_en_la_transaccion_de_negocio(self):
        servicio = HistorialService()
        repositorio = Mock()
        servicio.configurar_persistencia(repositorio)
        evento = HistorialRead(
            id="9cc6c3df-5d25-45c6-95e7-d8056cbff64e",
            expediente_id="EXP-TEST",
            accion="OP_INVALIDADA",
            usuario="Secretario Técnico",
            fecha=datetime.now(timezone.utc),
            entidad_tipo="DOCUMENTO",
            entidad_id="DOC-000001",
            documento_op_id="DOC-000001",
        )
        token = iniciar_contexto_actor()
        try:
            registrar_evento_historial_transaccional(evento)
            recibido = servicio.registrar(
                "EXP-TEST",
                "OP_INVALIDADA",
                entidad_tipo="DOCUMENTO",
                entidad_id="DOC-000001",
                documento_op_id="DOC-000001",
            )
        finally:
            finalizar_contexto_actor(token)

        self.assertIs(recibido, evento)
        repositorio.guardar.assert_not_called()

    def test_falla_de_persistencia_no_deja_evento_falso_en_memoria(self):
        servicio = HistorialService()
        repositorio = Mock()
        repositorio.guardar.side_effect = RuntimeError("fallo de persistencia")
        servicio.configurar_persistencia(repositorio)

        with self.assertRaisesRegex(RuntimeError, "fallo de persistencia"):
            servicio.registrar("EXP-TEST", "EXPEDIENTE_CERRADO")

        self.assertEqual(servicio._historial, {})


if __name__ == "__main__":
    unittest.main()
