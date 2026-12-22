from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.security import autorizar_operacion
from app.main import app
from app.schemas.auth import UsuarioRead
from app.schemas.documento import DocumentoRead


class ArchivosProtegidosTest(unittest.TestCase):
    def setUp(self):
        carpeta = Path(self.enterContext(TemporaryDirectory()))
        uploads = carpeta / "expedientes"
        self.documento = uploads / "EXP-TEST" / "op.pdf"
        self.documento.parent.mkdir(parents=True)
        self.documento.write_bytes(b"%PDF-1.4\nPDF de prueba\n")
        self.docx = carpeta / "backend-storage" / "exports" / "EXP-TEST" / "disposicion.docx"
        self.docx.parent.mkdir(parents=True)
        self.docx.write_bytes(b"docx guardado")
        self.enterContext(patch("app.api.expedientes.STORAGE_ROOT", uploads))
        self.enterContext(patch("app.api.disposiciones.STORAGE_DIR", carpeta / "backend-storage"))
        self.exp = SimpleNamespace(id="EXP-TEST", estado="ARCHIVADO")
        self.enterContext(patch("app.api.expedientes.obtener_expediente", return_value=self.exp))
        registro = DocumentoRead(
            id="DOC-000001", expediente_id=self.exp.id, tipo="OP", nombre_archivo="Orden de Pago ñ.pdf",
            ruta=str(self.documento), fecha_carga=datetime(2026, 12, 1), estado_op="INVALIDADA",
        )
        self.registros = self.enterContext(patch(
            "app.api.expedientes.documento_service.obtener",
            side_effect=lambda expediente, documento: registro if (expediente, documento) == (self.exp.id, registro.id) else None,
        ))
        self.disposicion = SimpleNamespace(
            expediente_id=self.exp.id, ruta_docx="exports/EXP-TEST/disposicion.docx",
            fondo_interviniente="FONDO COMPENSADOR", numero_disposicion="009/2026.",
            fecha_emision=datetime(2027, 1, 1),
        )
        self.enterContext(patch("app.api.disposiciones.disposicion_repository.obtener_por_id", return_value=self.disposicion))
        self.historial = self.enterContext(patch("app.api.expedientes.historial_service"))
        consulta = UsuarioRead(
            id="usr", nombre="Lector de prueba", email="lector@example.invalid", rol="CONSULTA",
            activo=True, creado_en=datetime(2026, 12, 1),
        )
        self.enterContext(patch(
            "app.core.security.auth_service.usuario_por_token",
            side_effect=lambda token: consulta if token == "sesion-de-prueba" else None,
        ))
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer sesion-de-prueba"}
        self.ruta = "/expedientes/EXP-TEST/documentos/DOC-000001"

    def test_consulta_pdf_invalidado_en_expedientes_activos_y_terminales(self):
        for estado in ("VALIDADO", "CERRADO", "ARCHIVADO"):
            self.exp.estado = estado
            with self.subTest(estado=estado):
                vista = self.client.get(self.ruta + "/vista-previa", headers=self.headers)
                descarga = self.client.get(self.ruta + "/descargar", headers={
                    **self.headers, "Origin": "http://127.0.0.1:5174",
                })
                self.assertEqual((vista.status_code, descarga.status_code), (200, 200))
                self.assertEqual(vista.content, descarga.content)
                self.assertEqual(vista.headers["content-type"], "application/pdf")
                self.assertTrue(vista.headers["content-disposition"].startswith("inline;"))
                self.assertIn("Orden%20de%20Pago%20%C3%B1.pdf", descarga.headers["content-disposition"])
                self.assertEqual(descarga.headers["cache-control"], "private, no-store")
                self.assertIn("content-disposition", descarga.headers["access-control-expose-headers"].lower())
                self.assertEqual(self.client.post(self.ruta + "/analisis-op", headers=self.headers).status_code, 403)
        self.historial.registrar.assert_not_called()

    def test_sin_sesion_y_sesion_vencida_no_alcanzan_el_archivo(self):
        for ruta in (self.ruta + "/vista-previa", self.ruta + "/descargar", "/disposiciones/DISP-1/descargar"):
            self.assertEqual(self.client.get(ruta).status_code, 401)
            vencida = self.client.get(ruta, headers={"Authorization": "Bearer vencida"})
            self.assertEqual(vencida.status_code, 401)
            self.assertIn("expiró", vencida.json()["detail"])
        self.registros.assert_not_called()

    def test_descarga_respeta_denegacion_de_la_dependencia_de_autorizacion(self):
        def denegar():
            raise HTTPException(status_code=403, detail="Permiso insuficiente.")

        with patch.dict(app.dependency_overrides, {autorizar_operacion: denegar}):
            self.assertEqual(self.client.get(self.ruta + "/descargar", headers=self.headers).status_code, 403)
        self.registros.assert_not_called()

    def test_documento_inexistente_y_ruta_fuera_del_expediente(self):
        ajeno = self.ruta.replace("EXP-TEST", "EXP-OTRO")
        self.assertEqual(self.client.get(ajeno + "/descargar", headers=self.headers).status_code, 404)
        with patch("app.api.expedientes.documento_service.obtener", return_value=SimpleNamespace(
            ruta=str(self.docx), nombre_archivo="ajeno.docx",
        )):
            self.assertEqual(self.client.get(self.ruta + "/descargar", headers=self.headers).status_code, 404)

    def test_docx_definitivo_solo_por_ruta_autenticada(self):
        respuesta = self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers)
        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta.content, self.docx.read_bytes())
        self.assertIn("DISPOSICION_FC_009-2026.docx", respuesta.headers["content-disposition"])
        self.assertEqual(self.client.get("/storage/exports/EXP-TEST/disposicion.docx").status_code, 404)

    def test_listado_y_descarga_historica_en_consulta_sin_regenerar(self):
        for estado in ("CERRADO", "ARCHIVADO"):
            self.exp.estado = estado
            with self.subTest(estado=estado), patch(
                "app.api.expedientes.consulta_disposicion_service.listar_por_expediente", return_value=[],
            ) as listar, patch("app.services.disposicion_docx.DisposicionDocxService.generar_docx_definitivo") as generar:
                listado = self.client.get("/expedientes/EXP-TEST/disposiciones", headers=self.headers)
                self.assertEqual(listado.status_code, 200)
                listar.assert_called_once_with("EXP-TEST")
                archivo = self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers)
                self.assertEqual(archivo.content, self.docx.read_bytes())
                self.assertEqual(archivo.status_code, 200)
                self.assertEqual(self.client.post(
                    "/disposiciones/DISP-1/formalizacion", headers=self.headers, json={"fecha_formalizacion": "2026-12-08"},
                ).status_code, 403)
                generar.assert_not_called()

    def test_word_ausente_o_ajeno_no_se_regenera(self):
        self.disposicion.ruta_docx = "exports/EXP-AJENO/disposicion.docx"
        ajeno = self.docx.parents[1] / "EXP-AJENO" / self.docx.name
        ajeno.parent.mkdir()
        ajeno.write_bytes(b"ajeno")
        with patch("app.services.disposicion_docx.DisposicionDocxService.generar_docx_definitivo") as generar:
            self.assertEqual(self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers).status_code, 404)
            self.disposicion.ruta_docx = "exports/EXP-TEST/no-existe.docx"
            self.assertEqual(self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers).status_code, 404)
            generar.assert_not_called()

    def test_descarga_emitida_preserva_bytes_si_cambian_los_recursos_del_catalogo(self):
        ruta = "/disposiciones/DISP-1/descargar"
        anterior = self.client.get(ruta, headers=self.headers)
        self.assertEqual(anterior.status_code, 200)
        with (
            patch("app.core.plantillas_documentales.PLANTILLA_PRESENTACION", Path("otro-modelo.docx")),
            patch("app.core.plantillas_documentales.VERSION_TEXTO_FC", "Versión sintética de prueba"),
            patch("app.services.disposicion_docx.DisposicionDocxService.generar_docx_definitivo") as generar,
        ):
            posterior = self.client.get(ruta, headers=self.headers)
        self.assertEqual(posterior.status_code, 200)
        self.assertEqual(posterior.content, anterior.content)
        self.assertEqual(posterior.content, self.docx.read_bytes())
        generar.assert_not_called()

    def test_preview_autenticada_proyecta_el_borrador_guardado_sin_emision(self):
        ruta = self.ruta + "/disposicion/borrador/vista-previa"
        campos = {"visto": "VISTO", "considerando": "CONSIDERANDO", "dispone": "DISPONE"}
        borrador = SimpleNamespace(
            **campos, obsoleto=False, estado="BORRADOR_PLANTILLA", version=1,
            numero_disposicion=None,
        )
        with patch("app.api.expedientes.disposicion_service.consultar_borrador", return_value=borrador) as cargar, patch(
            "app.api.expedientes.disposicion_docx_service.vista_previa_definitiva", return_value="Texto proyectado",
        ) as proyectar, patch("app.api.expedientes.emision_disposicion_service.emitir") as emitir, patch(
            "app.api.expedientes.disposicion_service.generar_borrador",
        ) as generar:
            self.assertEqual(self.client.get(ruta).status_code, 401)
            cargar.assert_not_called()
            respuesta = self.client.get(ruta, headers=self.headers, params={"numero": "148 / 2026."})
            self.assertEqual(respuesta.status_code, 200)
            self.assertEqual(respuesta.json(), {"texto": "Texto proyectado", "version": 1, **campos})
            proyectar.assert_called_once_with(borrador, self.exp, "148/2026")
            cargar.return_value = None
            self.assertEqual(self.client.get(ruta, headers=self.headers).status_code, 404)
            generar.assert_not_called()
            emitir.assert_not_called()

    def test_nombre_administrativo_usa_anio_de_emision_si_el_numero_no_lo_incluye(self):
        self.disposicion.numero_disposicion = "009"
        respuesta = self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers)
        self.assertEqual(respuesta.status_code, 200)
        self.assertIn("DISPOSICION_FC_009-2027.docx", respuesta.headers["content-disposition"])

    def test_descarga_de_otro_fondo_conserva_el_nombre_del_archivo(self):
        self.disposicion.fondo_interviniente = "CUFP"
        respuesta = self.client.get("/disposiciones/DISP-1/descargar", headers=self.headers)
        self.assertEqual(respuesta.status_code, 200)
        self.assertIn("disposicion.docx", respuesta.headers["content-disposition"])

    def test_vista_previa_no_renderiza_html_almacenado_como_pdf(self):
        self.documento.write_bytes(b"<html>archivo de prueba</html>")
        self.assertEqual(
            self.client.get(self.ruta + "/vista-previa", headers=self.headers).status_code, 415
        )
