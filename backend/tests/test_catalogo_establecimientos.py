import os
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import usuario_actual
from app.domain.roles import RolUsuario
from app.infrastructure.database.models.establecimiento_model import EstablecimientoModel
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.repositories.solicitud_intervencion_postgres_repository import PostgresSolicitudIntervencionRepository
from app.services.solicitud_intervencion_service import SolicitudIntervencionService
from app.infrastructure.database.session import crear_motor
from app.main import app
from app.schemas.establecimiento import EstablecimientoCreate
from app.services.catalogos import CatalogoService, CodigoEstablecimientoDuplicado


def datos(codigo="ENSAYO-001"):
    return EstablecimientoCreate(clave_provincial=codigo, tipo="EP", nombre_abreviado="EP N° 5",
                                nombre_completo="Denominación sintética")


class CatalogoEstablecimientosTest(unittest.TestCase):
    def setUp(self):
        motor = create_engine("sqlite://", connect_args={"check_same_thread": False},
                              poolclass=StaticPool)
        self.addCleanup(motor.dispose)
        EstablecimientoModel.__table__.create(motor)
        SolicitudIntervencionModel.__table__.create(motor)
        self.fabrica = sessionmaker(motor)
        self.catalogo = CatalogoService(self.fabrica)

    def test_estado_y_cambio_de_denominacion_preservan_snapshot_y_codigo(self):
        original = self.catalogo.crear_establecimiento(datos(" ensayo-001 "))
        self.assertEqual(original.clave_provincial, "ENSAYO-001")
        self.assertEqual(self.catalogo.listar_establecimientos("sintética")[0].id, original.id)
        with self.assertRaises(CodigoEstablecimientoDuplicado):
            self.catalogo.crear_establecimiento(datos("ensayo-001"))
        nuevo = self.catalogo.modificar(original.id, datos().model_copy(update={"nombre_abreviado": "EP N° 6"}))
        self.assertEqual(nuevo.id, original.id)
        self.catalogo.cambiar_estado(original.id, False)
        self.assertEqual(self.catalogo.listar_establecimientos(), [])
        self.assertEqual(self.catalogo.listar_establecimientos(incluir_inactivos=True)[0].id, original.id)
        with self.assertRaises(ValueError):
            self.catalogo.identificar_activo(identificador=original.id)
        self.assertEqual(original.nombre_abreviado, "EP N° 5")

    def test_importacion_confirmada_atomica_y_errores(self):
        encabezado = "clave_provincial;nombre_completo;nombre_abreviado;tipo;numero\n"
        csv_valido = (encabezado + "00001;Denominación;EP N° 5;EP;\n").encode()
        revision = self.catalogo.importar_csv(csv_valido)
        self.assertEqual(revision["validas"], 1)
        self.assertEqual(self.catalogo.listar_establecimientos(), [])
        with self.assertRaises(ValueError):
            self.catalogo.importar_csv(csv_valido + b"\n", revision["huella"])
        self.assertEqual(self.catalogo.importar_csv(csv_valido, revision["huella"])["guardadas"], 1)
        mezcla = (encabezado + "00001;A;EP N° 5;EP;\n00002;B;EP N° 6;EP;\n00002;C;EP N° 7;EP;\n002;; ;EP;\n").encode()
        revision = self.catalogo.importar_csv(mezcla)
        self.assertEqual(len(revision["errores"]), 3)
        self.assertEqual(self.catalogo.importar_csv(mezcla, revision["huella"])["guardadas"], 0)
        self.assertEqual([fila.clave_provincial for fila in self.catalogo.listar_establecimientos()], ["00001"])

    def test_padron_sintetico_con_cuee_pendiente_y_duplicado_inactivo(self):
        encabezado = "clave_provincial,cuee,nombre_completo,nombre_abreviado,tipo\n"
        filas = [f"FICTICIO-{i:03d},{i:08d},Escuela de prueba {i},EP N° {i},Escuela Primaria\n"
                 for i in range(1, 54)]
        filas.append("FICTICIO-054,,Escuela de prueba 54,EA N° 54,Escuela de Artística\n")
        contenido = (encabezado + "".join(filas)).encode()
        revision = self.catalogo.importar_csv(contenido)
        self.assertEqual(revision["validas"], 54)
        self.assertEqual(len(revision["advertencias"]), 1)
        self.assertEqual(self.catalogo.importar_csv(contenido, revision["huella"])["guardadas"], 54)
        original = self.catalogo.listar_establecimientos("00000001")[0]
        self.catalogo.cambiar_estado(original.id, False)
        duplicado = (encabezado + "OTRO,00000001,Escuela ficticia,EP N° 60,EP\n").encode()
        self.assertEqual(len(self.catalogo.importar_csv(duplicado)["errores"]), 1)

    def test_permisos_y_snapshot_de_integracion_suna(self):
        from types import SimpleNamespace

        actor = SimpleNamespace(rol=RolUsuario.OPERADOR, nombre="Usuario sintético")
        with patch("app.api.catalogos.catalogo_service", self.catalogo), patch(
            "app.api.solicitudes.validar_png"
        ), patch("app.api.solicitudes.solicitud_intervencion_service",
                 SolicitudIntervencionService(PostgresSolicitudIntervencionRepository(self.fabrica))):
            app.dependency_overrides[usuario_actual] = lambda: actor
            try:
                cliente = TestClient(app)
                ruta = "/catalogos/establecimientos"
                for metodo, sufijo in (("POST", ""), ("GET", "/administracion"),
                                       ("PUT", "/identificador"), ("PATCH", "/identificador/estado"),
                                       ("POST", "/importacion")):
                    respuesta = cliente.request(metodo, ruta + sufijo, json=datos().model_dump())
                    self.assertEqual(respuesta.status_code, 403, respuesta.text)
                actor.rol = RolUsuario.ADMINISTRADOR
                respuesta = cliente.post(ruta, json=datos().model_dump())
                self.assertEqual(respuesta.status_code, 200, respuesta.text)
                identificador = respuesta.json()["id"]
                actor.rol = RolUsuario.OPERADOR
                self.assertEqual(cliente.get(ruta).json()[0]["id"], identificador)

                respuesta = cliente.post("/solicitudes/suna", data={
                    "numero_solicitud": "B1-SINTETICA", "establecimiento": "Texto cliente",
                    "establecimiento_id": identificador, "solicitante": "Prueba", "motivo": "Prueba",
                    "prioridad": "Normal",
                }, files={"archivo": ("SUNA_12345.png", b"fixture", "image/png")})
                self.assertEqual(respuesta.status_code, 201, respuesta.text)
                self.assertEqual(respuesta.json()["establecimiento"], "EP N° 5")
                self.assertEqual(respuesta.json()["establecimiento_id"], identificador)
            finally:
                app.dependency_overrides.pop(usuario_actual, None)


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class CatalogoProcesosPostgresTest(unittest.TestCase):
    def test_migracion_y_persistencia_visible_desde_dos_procesos(self):
        motor = crear_motor(escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        with motor.connect() as conexion:
            self.assertEqual(conexion.exec_driver_sql("select current_database()").scalar_one(), "sigdst_fc03_upgrade_test")
            self.assertEqual(conexion.exec_driver_sql("select version_num from alembic_version").scalar_one(), "20261217_0038")
        codigo = f"PRUEBA-{uuid4().hex}"
        catalogo = CatalogoService(sessionmaker(motor))
        creado = catalogo.crear_establecimiento(datos(codigo))
        try:
            script = (
                "from app.services.catalogos import catalogo_service; import sys; "
                "filas = catalogo_service.listar_establecimientos(sys.argv[1]); "
                "assert len(filas) == 1 and filas[0].id == sys.argv[2]"
            )
            for _ in range(2):
                subprocess.run([sys.executable, "-c", script, codigo, creado.id],
                               cwd=Path(__file__).resolve().parents[1], check=True, timeout=15)
        finally:
            with motor.begin() as conexion:
                conexion.execute(EstablecimientoModel.__table__.delete().where(EstablecimientoModel.id == creado.id))
