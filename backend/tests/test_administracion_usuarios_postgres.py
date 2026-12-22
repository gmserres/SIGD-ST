import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateSchema, DropSchema

from app.api import auth
from app.commands import recuperar_administrador
from app.core import security
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.usuario_model import HistorialUsuarioModel, SesionUsuarioModel, UsuarioModel
from app.infrastructure.database.session import crear_motor
from app.schemas.auth import UsuarioCreate
from app.services.auth import AuthService, GestionUsuarioError


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class AdministracionUsuariosPostgresTest(unittest.TestCase):
    def setUp(self):
        motor = crear_motor(os.environ["SIGD_ST_TEST_DATABASE_URL"], escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        esquema = "adm_d1_" + uuid4().hex
        with motor.begin() as conexion:
            conexion.execute(CreateSchema(esquema))
        def limpiar():
            with motor.begin() as conexion:
                conexion.execute(DropSchema(esquema, cascade=True))
        self.addCleanup(limpiar)
        aislado = motor.execution_options(schema_translate_map={None: esquema})
        Base.metadata.create_all(aislado, tables=[
            UsuarioModel.__table__, SesionUsuarioModel.__table__, HistorialUsuarioModel.__table__,
        ])
        self.service = AuthService(sessionmaker(aislado))
        for modulo in (auth, security):
            entorno = patch.object(modulo, "auth_service", self.service)
            entorno.start()
            self.addCleanup(entorno.stop)
        app = FastAPI()
        app.include_router(auth.router, prefix="/auth")
        app.get("/protegido", dependencies=[Depends(security.usuario_actual)])(lambda: {})
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.clave = "Sintetica-inicial-ADM"
        self.admin = self.service.crear_usuario(UsuarioCreate(
            nombre="Administradora de prueba", email="admin@example.invalid",
            rol="ADMINISTRADOR", password=self.clave,
        ))

    def ingresar(self, email, clave, codigo=200):
        respuesta = self.client.post("/auth/login", json={"email": email, "password": clave})
        self.assertEqual(respuesta.status_code, codigo)
        return {"Authorization": "Bearer " + respuesta.json()["access_token"]} if codigo == 200 else {}

    def test_ciclo_por_api_auditoria_permisos_y_recuperacion(self):
        admin = self.ingresar(self.admin.email, self.clave)
        base = "/auth/usuarios"
        datos = {"nombre": "Operadora", "email": "operador@example.invalid", "rol": "OPERADOR"}
        alta = self.client.post(base, headers=admin, json={**datos, "password": self.clave})
        self.assertEqual(alta.status_code, 201)
        usuario = alta.json()["id"]
        temporal = self.ingresar(datos["email"], self.clave)
        self.assertEqual(self.client.get("/protegido", headers=temporal).status_code, 403)
        self.assertEqual(self.client.get(base, headers=temporal).status_code, 403)
        definitiva = "Sintetica-definitiva-ADM"
        self.assertEqual(self.client.post("/auth/cambiar-clave", headers=temporal,
                                         json={"password": definitiva}).status_code, 204)
        self.assertEqual(self.client.get("/protegido", headers=temporal).status_code, 401)
        sesion = self.ingresar(datos["email"], definitiva)
        self.assertEqual(self.client.post(base, headers=sesion, json={**datos, "password": self.clave}).status_code, 403)
        ruta = base + "/" + usuario
        datos.update(nombre="Nombre modificado", rol="CONSULTA")
        cambio = self.client.put(ruta, headers=admin, json=datos)
        self.assertEqual(cambio.json()["id"], usuario)
        self.assertEqual(self.client.get("/auth/me", headers=sesion).status_code, 401)
        sesion = self.ingresar(datos["email"], definitiva)
        self.assertEqual(self.client.get("/auth/me", headers=sesion).json()["rol"], "CONSULTA")
        fallida = self.client.post(ruta + "/restablecer-clave", headers=admin, json={"password": "secreto!"})
        self.assertEqual(fallida.status_code, 422)
        self.assertNotIn("secreto!", fallida.text)
        self.assertEqual(self.client.patch(ruta + "/estado", headers=admin, json={"activo": False}).status_code, 200)
        self.ingresar(datos["email"], definitiva, 401)
        self.assertEqual(self.client.patch(ruta + "/estado", headers=admin, json={"activo": True}).status_code, 200)
        self.assertEqual(self.client.get("/auth/me", headers=sesion).status_code, 401)
        self.assertEqual(self.client.post(ruta + "/restablecer-clave", headers=admin,
                                          json={"password": self.clave}).status_code, 204)
        self.ingresar(datos["email"], definitiva, 401)
        self.assertEqual(self.client.get("/protegido", headers=self.ingresar(datos["email"], self.clave)).status_code, 403)
        with (patch.object(recuperar_administrador, "auth_service", self.service),
              patch.object(recuperar_administrador, "getpass", return_value=definitiva),
              patch("sys.argv", ["recuperar_administrador", self.admin.id, "--referencia", "Incidencia de prueba"])):
            recuperar_administrador.main()
        self.assertEqual(self.client.get("/auth/me", headers=admin).status_code, 401)
        self.assertEqual(self.client.get("/protegido", headers=self.ingresar(self.admin.email, definitiva)).status_code, 403)
        historial = self.service.historial_usuarios()
        self.assertEqual({h["operacion"] for h in historial}, {
            "ALTA", "MODIFICACION", "CAMBIO_ROL", "DESHABILITACION", "HABILITACION",
            "RESTABLECIMIENTO", "RECUPERACION_TECNICA",
        })
        self.assertNotIn(self.clave, str(historial))
        self.assertNotIn(definitiva, str(historial))

    def test_administradores_concurrentes_no_pueden_deshabilitarse_entre_si(self):
        otro = self.service.crear_usuario(UsuarioCreate(
            nombre="Otro administrador", email="otro@example.invalid", rol="ADMINISTRADOR", password=self.clave,
        ))
        barrera = Barrier(2, timeout=5)

        def deshabilitar(par):
            activo, afectado = par
            barrera.wait()
            try:
                self.service.actualizar_estado(afectado.id, False, activo)
                return True
            except GestionUsuarioError:
                return False

        with ThreadPoolExecutor(max_workers=2) as ejecutor:
            self.assertCountEqual(list(ejecutor.map(deshabilitar, [(self.admin, otro), (otro, self.admin)])), [True, False])
        [ultimo] = [u for u in self.service.listar_usuarios() if u.activo]
        with self.assertRaisesRegex(GestionUsuarioError, "al menos un administrador"):
            self.service.modificar_usuario(ultimo.id, ultimo.model_copy(update={"rol": "CONSULTA"}), ultimo)
