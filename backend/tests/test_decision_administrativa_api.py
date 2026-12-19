import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

from app.api.decisiones import crear_decision
from app.schemas.decision_administrativa import (
    DecisionAdministrativaCreate,
    DecisionAdministrativaRead,
)


class DecisionAdministrativaApiActorTest(unittest.TestCase):
    def test_decision_usa_el_usuario_autenticado_y_no_el_del_payload(self):
        actor = SimpleNamespace(nombre="Usuario autenticado")
        data = DecisionAdministrativaCreate(
            solicitud_intervencion_id="SOL-1",
            autoridad_decisora="Consejo Escolar",
            fecha_decision=date(2026, 12, 2),
            resultado="Aprobar intervención",
            fundamento="Prueba de atribución",
            fondo_interviniente="FONDO_COMPENSADOR",
            usuario_registrante="Secretario Técnico",
        )
        esperada = data.model_copy(update={"usuario_registrante": actor.nombre})
        respuesta = DecisionAdministrativaRead(
            id_decision="DEC-1",
            solicitud_intervencion_id="SOL-1",
            autoridad_decisora="Consejo Escolar",
            fecha_decision=date(2026, 12, 2),
            resultado="Aprobar intervención",
            fundamento="Prueba de atribución",
            fondo_interviniente="FONDO_COMPENSADOR",
            descripcion_fondo=None,
            usuario_registrante=actor.nombre,
        )
        with patch(
            "app.api.decisiones.decision_administrativa_service"
        ) as service:
            service.crear.return_value = respuesta
            actual = crear_decision(data, actor)

        self.assertEqual(actual.usuario_registrante, actor.nombre)
        service.crear.assert_called_once_with(esperada)


if __name__ == "__main__":
    unittest.main()
