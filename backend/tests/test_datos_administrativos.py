import unittest
from types import SimpleNamespace

from fastapi import HTTPException
from pydantic import ValidationError

from app.core.security import requerir_responsable_contractual
from app.domain.roles import RolUsuario
from app.schemas.decision_expediente import CrearExpedienteDesdeDecision
from app.schemas.expediente import ExpedienteCreate, NumerosExpediente


class DatosAdministrativosTest(unittest.TestCase):
    def test_altas_sin_numero_y_normalizacion_compartida(self):
        for schema in (ExpedienteCreate, CrearExpedienteDesdeDecision):
            self.assertEqual(schema().numero_interno, "")
            self.assertIsNone(schema().numero_gdeba)
            self.assertEqual(schema(numero_interno="  FC  123/2026 ").numero_interno, "FC 123/2026")

    def test_rechaza_numeros_invalidos(self):
        for numero in ("-" * 3, "A" * 256, "A\0", 123):
            with self.subTest(numero=numero), self.assertRaises(ValidationError):
                NumerosExpediente(numero_interno=numero)

    def test_permisos_de_edicion(self):
        for rol in (RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO):
            usuario = SimpleNamespace(rol=rol)
            self.assertIs(requerir_responsable_contractual(usuario), usuario)
        with self.assertRaises(HTTPException) as error:
            requerir_responsable_contractual(SimpleNamespace(rol=RolUsuario.OPERADOR))
        self.assertEqual(error.exception.status_code, 403)
