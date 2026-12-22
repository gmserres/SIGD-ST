from datetime import datetime
from pathlib import Path
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core import plantillas_documentales
from app.domain.roles import RolUsuario
from app.main import app
from app.schemas.auth import UsuarioRead
from app.services.disposiciones import DisposicionService
from app.services.disposicion_docx import PLANTILLA_PRESENTACION


class CatalogoPlantillasDocumentalesTest(unittest.TestCase):
    def test_correspondencia_con_el_motor(self):
        [plantilla] = plantillas_documentales.catalogo_plantillas_documentales()
        texto, word = plantilla["recursos"]
        motor = DisposicionService()
        self.assertEqual(texto["identificador"], motor._plantilla_fc.name)
        self.assertEqual(texto["version"], motor._plantilla_version)
        self.assertEqual(word["identificador"], PLANTILLA_PRESENTACION.name)
        self.assertIsNone(word["version"])
        self.assertEqual(plantilla["estado"], "Implementada")
        with patch.object(plantillas_documentales, "PLANTILLA_PRESENTACION", Path("ausente.docx")):
            [incompleta] = plantillas_documentales.catalogo_plantillas_documentales()
        self.assertEqual(incompleta["estado"], "Recursos incompletos")

    def test_permisos_y_solo_consulta(self):
        ruta = "/catalogos/plantillas-documentales"
        with TestClient(app) as cliente, patch("app.core.security.auth_service.usuario_por_token") as consultar:
            self.assertEqual(cliente.get(ruta).status_code, 401)
            cabeceras = {"Authorization": "Bearer sesion-sintetica"}
            for rol in RolUsuario:
                with self.subTest(rol=rol):
                    consultar.return_value = UsuarioRead(id="usuario", nombre="Prueba", email="d2@example.invalid",
                        rol=rol, activo=True, creado_en=datetime(2026, 12, 22))
                    respuesta = cliente.get(ruta, headers=cabeceras)
                    self.assertEqual(respuesta.status_code, 200 if rol in (
                        RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO,
                    ) else 403)
                    if respuesta.status_code == 200:
                        self.assertNotIn("storage", respuesta.text)
                        self.assertEqual(cliente.post(ruta, headers=cabeceras, json={}).status_code, 405)
                        self.assertEqual(cliente.get(ruta + "/descargar", headers=cabeceras).status_code, 404)
