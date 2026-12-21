import unittest
from unittest.mock import patch
from types import SimpleNamespace
from datetime import date
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

from app.infrastructure.database.models.parametros_model import HistorialConfiguracionModel, ParametrosInstitucionalesModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.schemas.parametros import CierreVigenciaUC, ParametrosInstitucionalesUpdate
from app.schemas.configuracion_uc import ConfiguracionUCRegistro
from app.application.configuracion_uc.determinar_procedimiento_contratacion import DeterminarProcedimientoContratacion
from app.application.configuracion_uc.obtener_configuracion_uc_vigente import (
    ConfiguracionUCVigenteNoEncontradaError, ObtenerConfiguracionUCVigente,
)
from app.infrastructure.database.base import Base
from app.infrastructure.database.repositories.configuracion_uc_postgres_repository import PostgresConfiguracionUCRepository

from app.services.analisis_op import AnalisisOPService
from app.services.parametros import ParametrosInstitucionalesService
from app.services.disposiciones import DisposicionService
from app.domain.roles import RolUsuario
from app.main import app
from app.schemas.auth import UsuarioCreate
from app.services.auth import AuthService
from app.infrastructure.database.repositories.expediente_postgres_repository import verificar_ejercicio_numero


class ParametrosInstitucionalesServiceTest(unittest.TestCase):
    def test_cambio_de_ejercicio_persiste_entre_instancias_y_registra_cambio_efectivo(self):
        motor = create_engine("sqlite://")
        self.addCleanup(motor.dispose)
        for tabla in (UsuarioModel.__table__, ParametrosInstitucionalesModel.__table__, HistorialConfiguracionModel.__table__):
            tabla.create(motor)
        fabrica = sessionmaker(motor)
        inicial = dict(
            ejercicio=2026, organismo="Consejo sintético", codigo_distrito="033", distrito="Prueba",
            localidad="Prueba", provincia="Buenos Aires", dependencia="Prueba", moneda="ARS",
            zona_horaria="America/Argentina/Buenos_Aires",
        )
        with fabrica.begin() as session:
            session.add(ParametrosInstitucionalesModel(id=1, **inicial))
        datos = ParametrosInstitucionalesUpdate(**{**inicial, "ejercicio": 2027}, motivo="Cambio de ejercicio")
        actor = SimpleNamespace(id="prueba")
        ParametrosInstitucionalesService(fabrica).actualizar(datos, actor)
        nuevo = ParametrosInstitucionalesService(fabrica)
        self.assertEqual(nuevo.obtener().ejercicio, 2027)
        self.assertEqual(nuevo.obtener().codigo_distrito, "033")
        nuevo.actualizar(datos, actor)
        [actuacion] = nuevo.historial()
        self.assertEqual((actuacion["anterior"]["ejercicio"], actuacion["nuevo"]["ejercicio"]), (2026, 2027))

    def test_numero_manual_rechaza_anio_incompatible_y_admite_ejercicio_anterior(self):
        verificar_ejercicio_numero("033-31/2026", 2026)
        with self.assertRaisesRegex(ValueError, "no coincide"):
            verificar_ejercicio_numero("033-31/2026", 2027)

    def test_fecha_op_e_imputacion_solo_a_partir_de_datos_explicitos(self):
        texto = "Fecha emisión: 03/01/2027\nEjercicio de imputación: 2026"
        self.assertEqual(AnalisisOPService._fecha_emision_sicoince(texto).isoformat(), "2027-01-03")
        self.assertEqual(AnalisisOPService._ejercicio_imputacion(texto), 2026)
        self.assertEqual(AnalisisOPService._ejercicio_imputacion("Ejercicio\n2026"), 2026)
        self.assertEqual(AnalisisOPService._fecha_emision_sicoince("Fecha Emisión\n07/12/2026").isoformat(), "2026-12-07")
        self.assertIsNone(AnalisisOPService._ejercicio_imputacion("OP 005/2026\n03/01/2027"))
        self.assertIsNone(AnalisisOPService._ejercicio_imputacion(texto + "\nEjercicio presupuestario: 2027"))
        with self.assertRaisesRegex(ValueError, "inequívocamente"):
            AnalisisOPService._fecha_emision_sicoince("Fecha factura: 03/01/2027")

    def test_dos_op_usan_vigencias_distintas_y_no_reclasifican_el_contrato(self):
        motor = create_engine("sqlite://")
        self.addCleanup(motor.dispose)
        Base.metadata.create_all(motor)
        fabrica = sessionmaker(motor)
        with fabrica.begin() as session:
            session.add(ParametrosInstitucionalesModel(
                id=1, ejercicio=2026, organismo="Consejo sintético", codigo_distrito="033",
                distrito="Prueba", localidad="Prueba", provincia="Buenos Aires",
                dependencia="Prueba", moneda="ARS", zona_horaria="America/Argentina/Buenos_Aires",
            ))
        repositorio = PostgresConfiguracionUCRepository(fabrica)
        servicio = ParametrosInstitucionalesService(fabrica)
        analisis = AnalisisOPService(DeterminarProcedimientoContratacion(
            ObtenerConfiguracionUCVigente(repositorio),
        ), repositorio)
        actor = SimpleNamespace(id="prueba")
        rangos = [
            dict(limite_inferior=0, limite_superior=1000, procedimiento="Factura Conformada",
                 articulo="18", inciso="C", referencia_normativa="Ley 13.981"),
            dict(limite_inferior=1000, limite_superior=2000, limite_inferior_inclusivo=False,
                 procedimiento="Procedimiento Abreviado", articulo="18", inciso="B", referencia_normativa="Ley 13.981"),
        ]
        datos = dict(moneda="ARS", resolucion="Resolución sintética", organismo_emisor="Prueba",
                     rangos=rangos, motivo="Ensayo aislado")
        primera = servicio.registrar_uc(ConfiguracionUCRegistro(
            **datos, fecha_inicio_vigencia=date(2026, 1, 1), valor_uc=1000,
        ), actor)
        siguiente = ConfiguracionUCRegistro(**datos, fecha_inicio_vigencia=date(2027, 1, 1), valor_uc=500)
        with self.assertRaisesRegex(ValueError, "superpone"):
            servicio.registrar_uc(siguiente, actor)
        servicio.cerrar_vigencia(primera.id_configuracion, CierreVigenciaUC(
            fecha_fin_vigencia=date(2026, 12, 31), motivo="Cierre sintético",
        ), actor)
        with self.assertRaises(ConfiguracionUCVigenteNoEncontradaError):
            analisis._determinar_contexto_uc("Fecha Emisión: 03/01/2027", Decimal("750000"), None)
        segunda = servicio.registrar_uc(siguiente, actor)
        op1 = analisis._determinar_contexto_uc("Fecha Emisión: 31/12/2026", Decimal("750000"), None)
        op2 = analisis._determinar_contexto_uc("Fecha Emisión: 03/01/2027", Decimal("750000"), op1["encuadre"])
        self.assertEqual((op1["id_configuracion"], op2["id_configuracion"]), (primera.id_configuracion, segunda.id_configuracion))
        self.assertEqual((Decimal(op1["cantidad_uc"]), Decimal(op2["cantidad_uc"])), (Decimal(750), Decimal(1500)))
        self.assertEqual(op1["encuadre"], op2["encuadre"])
        self.assertNotEqual(op2["encuadre"], op2["resultado_fecha_op"])
        self.assertEqual(servicio.consultar_uc(date(2026, 12, 31))[0].id_configuracion, primera.id_configuracion)
        self.assertEqual([a["accion"] for a in servicio.historial()], ["ALTA_UC", "VIGENCIA_UC", "ALTA_UC"])

    def test_regeneracion_mantiene_fecha_e_imputacion_confirmadas_al_cambiar_el_ejercicio_global(self):
        servicio = DisposicionService()
        op = SimpleNamespace(
            documento_op_id="DOC-000001", op_detectada=True, modo="ALFA_PDF_TEXTO",
            fecha_op="31/12/2026", contexto_uc={"fecha_op": "2026-12-31"}, ejercicio_imputacion=2026,
            importe_bruto=Decimal("400"), importe_neto=Decimal("400"), documentos_comerciales=[], retenciones=[],
            cantidad_uc=Decimal("4"), valor_uc=Decimal("100"), norma_uc="Resolución sintética",
            procedimiento="Factura Conformada", articulo="18", inciso="C", fondo="Fondo Compensador",
            advertencias=[],
        )
        expediente = SimpleNamespace(
            numero_interno="033-1/2026", id_suna="999", ejercicio=2026,
            configuracion_uc_id=None, establecimiento="EP de prueba", objeto="Prueba",
        )
        habilitacion = SimpleNamespace(
            proveedor_definitivo_razon_social="Proveedor sintético", proveedor_definitivo_cuit="30718078063",
            seleccion_proveedor_id=None, control_proveedor_op_id=None, proveedor_definitivo_id=None,
            estado=None,
        )
        identidad = SimpleNamespace(ejercicio=2026, localidad="Miramar", distrito="General Alvarado")
        with (
            patch("app.services.disposiciones.analisis_op_service.reconstruir_documento", return_value=op),
            patch("app.services.disposiciones.expediente_service.obtener", return_value=expediente),
            patch("app.services.disposiciones.validacion_service.obtener_vigente", return_value=None),
            patch("app.services.disposiciones.checklist_fisico_service.obtener", return_value=None),
            patch.object(servicio, "_datos_op_documento", return_value=(None, "2026-62")),
            patch("app.services.disposiciones.parametros_institucionales_service.obtener", return_value=identidad),
        ):
            inicial = servicio._preparar_borrador("EXP-000001", "DOC-000001", habilitacion)
            self.assertEqual(inicial.fecha_disposicion, date(2026, 12, 31))
            anterior = inicial.model_copy(update={"fecha_disposicion": date(2027, 1, 2), "ejercicio": 2027})
            identidad.ejercicio = 2028
            nuevo = servicio._preparar_borrador("EXP-000001", "DOC-000001", habilitacion, anterior)
        self.assertEqual((nuevo.ejercicio, nuevo.ejercicio_imputacion, nuevo.fecha_disposicion),
                         (2027, 2026, date(2027, 1, 2)))
        self.assertIn("Ejercicio Año **2026**", nuevo.dispone)
        self.assertIn("2 de enero de 2027", nuevo.visto)

    def test_permisos_efectivos_de_configuracion(self):
        motor = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.addCleanup(motor.dispose)
        Base.metadata.create_all(motor)
        fabrica = sessionmaker(motor)
        auth = AuthService(fabrica)
        params = ParametrosInstitucionalesService(fabrica)
        inicial = dict(
            ejercicio=2026, organismo="Consejo sintético", codigo_distrito="033", distrito="Prueba",
            localidad="Prueba", provincia="Buenos Aires", dependencia="Prueba", moneda="ARS",
            zona_horaria="America/Argentina/Buenos_Aires",
        )
        with fabrica.begin() as session:
            session.add(ParametrosInstitucionalesModel(id=1, **inicial))
        cliente = TestClient(app)
        ruta = "/expedientes/administracion"
        with (
            patch("app.api.auth.auth_service", auth),
            patch("app.core.security.auth_service", auth),
            patch("app.api.expedientes.parametros_institucionales_service", params),
        ):
            self.assertEqual(cliente.get(ruta + "/parametros").status_code, 401)
            for rol in RolUsuario:
                email = f"{rol.value.lower()}@example.test"
                clave = "Clave sintética 01"
                auth.crear_usuario(UsuarioCreate(nombre=rol.value, email=email, password=clave, rol=rol))
                token = cliente.post("/auth/login", json={"email": email, "password": clave}).json()["access_token"]
                headers = {"Authorization": f"Bearer {token}"}
                self.assertEqual(cliente.get(ruta + "/parametros", headers=headers).status_code, 200)
                self.assertEqual(cliente.get(ruta + "/uc", headers=headers).status_code, 200)
                permitido = rol in (RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO)
                for destino in ("/uc/previsualizacion", "/uc"):
                    respuesta_uc = cliente.post(ruta + destino, json={}, headers=headers)
                    self.assertEqual(respuesta_uc.status_code, 422 if permitido else 403, respuesta_uc.text)
                respuesta = cliente.put(ruta + "/parametros", json={**inicial, "motivo": "Prueba"}, headers=headers)
                self.assertEqual(respuesta.status_code, 200 if permitido else 403, respuesta.text)
                historial = cliente.get(ruta + "/configuracion/historial", headers=headers)
                self.assertEqual(historial.status_code, 200 if permitido else 403, historial.text)
