import os
import unittest
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.domain.roles import RolUsuario
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.proveedor_model import ProveedorActuacionModel, ProveedorModel
from app.infrastructure.database.models.usuario_model import SesionUsuarioModel, UsuarioModel
from app.infrastructure.database.repositories.proveedor_postgres_repository import PostgresProveedorRepository
from app.infrastructure.database.session import crear_motor
from app.main import app
from app.schemas.auth import UsuarioCreate
from app.schemas.proveedor import ProveedorCreate, ProveedorEstadoUpdate, ProveedorUpdate
from app.services.auth import AuthService
from app.services.proveedor_service import ProveedorService
from app.services.importacion_proveedores import leer_csv_sicoince


TABLAS = [UsuarioModel.__table__, SesionUsuarioModel.__table__, ProveedorModel.__table__, ProveedorActuacionModel.__table__]


def csv_proveedores(*filas):
    return ("Cuit;Razon Social\n" + "\n".join(filas) + "\n;\n").encode("utf-8-sig")


class SicoinceFormatoTest(unittest.TestCase):
    def test_formato_original_bom_especiales_comillas_y_filas_vacias(self):
        [fila] = leer_csv_sicoince(csv_proveedores('30-71807806-3;"Construcción; Río Ñandú"', ""))
        self.assertEqual((fila.fila, fila.cuit, fila.razon_social),
                         (2, "30718078063", "Construcción; Río Ñandú"))

    def test_rechaza_encabezados_y_clasifica_filas(self):
        with self.assertRaisesRegex(ValueError, "encabezados"):
            leer_csv_sicoince(b"Cuit,Razon Social\n30718078063,Prueba")
        filas = leer_csv_sicoince(csv_proveedores(
            "30-71807806-3;Nombre", "", "30718078063;Duplicado", "30000000008;Mal CUIT", "sin separador",
        ))
        self.assertEqual([fila.fila for fila in filas], [2, 4, 5, 6])
        self.assertEqual([fila.estado for fila in filas], ["duplicado", "duplicado", "invalido", "invalido"])


class MaestroProveedorHttpTest(unittest.TestCase):
    def test_matriz_real_y_validacion_de_altas(self):
        motor = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.addCleanup(motor.dispose)
        Base.metadata.create_all(motor, tables=TABLAS)
        fabrica = sessionmaker(motor)
        auth = AuthService(fabrica)
        proveedores = ProveedorService(PostgresProveedorRepository(fabrica))
        cliente = TestClient(app)
        with ExitStack() as pila:
            pila.enter_context(patch("app.api.auth.auth_service", auth))
            pila.enter_context(patch("app.core.security.auth_service", auth))
            pila.enter_context(patch("app.api.proveedores.proveedor_service", proveedores))
            self.assertEqual(cliente.get("/proveedores").status_code, 401)
            for rol in RolUsuario:
                with self.subTest(rol=rol):
                    email = f"{rol.value.lower()}@example.test"
                    password = "Clave sintética 01"
                    usuario = auth.crear_usuario(UsuarioCreate(nombre=rol.value, email=email, password=password, rol=rol))
                    token = cliente.post("/auth/login", json={"email": email, "password": password}).json()["access_token"]
                    headers = {"Authorization": f"Bearer {token}"}
                    cuit = "30-71807806-3" if rol == RolUsuario.ADMINISTRADOR else "30-00000000-7"
                    autorizado = rol in (RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO)
                    self.assertEqual(cliente.get("/proveedores", headers=headers).status_code, 200)
                    alta = cliente.post("/proveedores", headers=headers, json={"cuit": cuit, "razon_social": "Prueba"})
                    self.assertEqual(alta.status_code, 201 if autorizado else 403, alta.text)
                    contenido = csv_proveedores(f"{cuit};Prueba")
                    archivo = {"archivo": ("sintetico.csv", contenido, "text/csv")}
                    previa = cliente.post("/proveedores/importacion", headers=headers, files=archivo)
                    self.assertEqual(previa.status_code, 200 if autorizado else 403, previa.text)
                    confirmacion = cliente.post("/proveedores/importacion", headers=headers, files=archivo,
                                                data={"confirmacion": sha256(contenido).hexdigest()})
                    self.assertEqual(confirmacion.status_code, 200 if autorizado else 403, confirmacion.text)
                    if autorizado:
                        self.assertEqual(previa.json()["cantidades"]["sin_diferencias"], 1)
                        self.assertEqual(confirmacion.json()["omitidas"], 1)
                        self.assertEqual(confirmacion.json()["incorporadas"], 0)
                    existente = alta.json() if autorizado else cliente.get("/proveedores", headers=headers).json()[0]
                    ruta = f"/proveedores/{existente['id_proveedor']}"
                    self.assertEqual(cliente.get(ruta, headers=headers).status_code, 200)
                    for sufijo, datos in (("", {"razon_social": "Actualizada", "motivo": "Corrección"}),
                                          ("/estado", {"activo": False, "motivo": "Prueba"}),
                                          ("/estado", {"activo": True, "motivo": "Prueba"})):
                        respuesta = cliente.patch(ruta + sufijo, headers=headers, json=datos)
                        self.assertEqual(respuesta.status_code, 200 if autorizado else 403, respuesta.text)
                    historial = cliente.get(ruta + "/historial", headers=headers)
                    self.assertEqual(historial.status_code, 200 if autorizado else 403, historial.text)
                    if autorizado:
                        self.assertEqual([fila["accion"] for fila in historial.json()],
                                         ["REACTIVACION", "DESACTIVACION", "CAMBIO_RAZON_SOCIAL", "ALTA"])
                        self.assertTrue(all(fila["usuario_id"] == usuario.id for fila in historial.json()))
                        for invalido in ({"cuit": "30-00000000-8", "razon_social": "Prueba"},
                                          {"cuit": cuit, "razon_social": "X" * 256},
                                          {"cuit": "３０７１８０７８０６３", "razon_social": "Prueba"}):
                            self.assertEqual(cliente.post("/proveedores", headers=headers, json=invalido).status_code, 422)
                        self.assertEqual(cliente.patch(ruta, headers=headers, json={
                            "razon_social": "Otro nombre", "motivo": "   ",
                        }).status_code, 422)
                        self.assertEqual(cliente.post("/proveedores", headers=headers, json={
                            "cuit": cuit, "razon_social": "Duplicado",
                        }).status_code, 409)
                        cliente.patch(ruta + "/estado", headers=headers, json={"activo": False, "motivo": "Baja"})
                        self.assertEqual(cliente.post("/proveedores", headers=headers, json={
                            "cuit": cuit, "razon_social": "Duplicado inactivo",
                        }).status_code, 409)


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class MaestroProveedorPostgresTest(unittest.TestCase):
    def test_concurrencia_deduplicacion_y_atomicidad(self):
        motor = crear_motor(escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        esquema = f"b21_{uuid4().hex}"
        with motor.begin() as c:
            self.assertEqual(c.scalar(text("select current_database()")), "sigdst_fc03_upgrade_test")
            self.assertEqual(c.scalar(text("select version_num from alembic_version")), "20261217_0037")
            c.execute(text(f"CREATE SCHEMA {esquema}"))
        self.addCleanup(self._eliminar_esquema, motor, esquema)
        aislado = motor.execution_options(schema_translate_map={None: esquema})
        Base.metadata.create_all(aislado, tables=TABLAS)
        fabrica = sessionmaker(aislado)
        actor = AuthService(fabrica).crear_usuario(UsuarioCreate(
            nombre="Responsable ficticio", email="responsable@example.test", password="Clave sintética 01",
            rol=RolUsuario.ADMINISTRADOR,
        ))
        servicio = ProveedorService(PostgresProveedorRepository(fabrica))
        proveedor = servicio.registrar(ProveedorCreate(cuit="30-71807806-3", razon_social="Inicial"), actor)
        with ThreadPoolExecutor(max_workers=2) as pool:
            nombre = pool.submit(servicio.modificar_razon_social, proveedor.id_proveedor,
                                 ProveedorUpdate(razon_social="Actualizada", motivo="Corrección"), actor)
            estado = pool.submit(servicio.actualizar_estado, proveedor.id_proveedor,
                                 ProveedorEstadoUpdate(activo=False, motivo="Baja"), actor)
            nombre.result()
            estado.result()
        observado = servicio.obtener_por_id(proveedor.id_proveedor)
        self.assertEqual((observado.razon_social, observado.activo), ("Actualizada", False))
        historial = servicio.historial(proveedor.id_proveedor)
        self.assertEqual(len(historial), 3)
        self.assertEqual({fila.accion: (fila.valor_anterior, fila.valor_nuevo) for fila in historial}, {
            "ALTA": (None, "Inicial"), "CAMBIO_RAZON_SOCIAL": ("Inicial", "Actualizada"),
            "DESACTIVACION": (True, False),
        })

        def impedir_historial(mapper, connection, registro):
            registro.usuario_id = str(uuid4())

        event.listen(ProveedorActuacionModel, "before_insert", impedir_historial)
        try:
            with self.assertRaises(IntegrityError):
                servicio.actualizar_estado(proveedor.id_proveedor, ProveedorEstadoUpdate(activo=True, motivo="Error"), actor)
        finally:
            event.remove(ProveedorActuacionModel, "before_insert", impedir_historial)
        self.assertEqual(servicio.obtener_por_id(proveedor.id_proveedor), observado)
        self.assertEqual(servicio.historial(proveedor.id_proveedor), historial)

        from app.domain.proveedor import CuitProveedorDuplicadoError
        def alta():
            try:
                servicio.registrar(ProveedorCreate(cuit="30-00000000-7", razon_social="Concurrente"), actor)
                return True
            except CuitProveedorDuplicadoError:
                return False

        with ThreadPoolExecutor(max_workers=2) as pool:
            intentos = [pool.submit(alta) for _ in range(2)]
            self.assertEqual(sum(intento.result() for intento in intentos), 1)

        self._verificar_importaciones(servicio, actor, proveedor)

    def _verificar_importaciones(self, servicio, actor, inactivo):
        contenido = csv_proveedores(
            "30718078063;Inicial",
            "30000000007;Otra razón social",
            "27123456780;Proveedor nuevo Álamo",
        )
        previa = servicio.importar_csv(contenido, actor)
        self.assertEqual([f.estado for f in previa["filas"]], ["inactivo", "razon_social_distinta", "nuevo"])
        self.assertEqual(len(servicio.listar()), 2)
        invalido = csv_proveedores("27123456780;Proveedor nuevo Álamo", "30000000008;Inválido")
        with self.assertRaisesRegex(ValueError, "inválidos"):
            servicio.importar_csv(invalido, actor, confirmacion=sha256(invalido).hexdigest())
        with self.assertRaisesRegex(ValueError, "archivo cambió"):
            servicio.importar_csv(contenido, actor, confirmacion="anterior")

        def impedir_historial(mapper, connection, registro):
            registro.usuario_id = str(uuid4())

        event.listen(ProveedorActuacionModel, "before_insert", impedir_historial)
        try:
            with self.assertRaises(IntegrityError):
                servicio.importar_csv(contenido, actor, confirmacion=previa["huella"])
        finally:
            event.remove(ProveedorActuacionModel, "before_insert", impedir_historial)
        self.assertEqual(len(servicio.listar()), 2)

        def confirmar():
            return servicio.importar_csv(contenido, actor, confirmacion=previa["huella"])

        with ThreadPoolExecutor(max_workers=2) as pool:
            intentos = [pool.submit(confirmar) for _ in range(2)]
            resultados = [intento.result() for intento in intentos]
        self.assertEqual(sorted(r["incorporadas"] for r in resultados), [0, 1])
        self.assertEqual(sorted(r["omitidas"] for r in resultados), [2, 3])
        self.assertTrue(all(r["observadas"] == 2 for r in resultados))
        nuevo = servicio.obtener_por_cuit("27123456780")
        [actuacion] = servicio.historial(nuevo.id_proveedor)
        self.assertIn(previa["huella"], actuacion.motivo)
        self.assertIn("SICOINCE", actuacion.motivo)
        self.assertEqual(actuacion.usuario_id, actor.id)
        self.assertEqual(actuacion.accion, "ALTA")
        self.assertFalse(servicio.obtener_por_id(inactivo.id_proveedor).activo)
        self.assertEqual(servicio.obtener_por_cuit("30000000007").razon_social, "Concurrente")
        self.assertIn(nuevo, servicio.listar(activo=True))
        self.assertNotIn(inactivo.id_proveedor, [p.id_proveedor for p in servicio.listar(activo=True)])

    @staticmethod
    def _eliminar_esquema(motor, esquema):
        with motor.begin() as c:
            c.execute(text(f"DROP SCHEMA {esquema} CASCADE"))
