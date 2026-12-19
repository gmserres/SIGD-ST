import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from uuid import uuid4

import fitz
from sqlalchemy import delete
from sqlalchemy.exc import DataError
from sqlalchemy.orm import sessionmaker

from app.core.settings import get_database_url
from app.domain.solicitud_intervencion import NumeroSolicitudDuplicadoError
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.repositories.solicitud_intervencion_postgres_repository import (
    PostgresSolicitudIntervencionRepository,
)
from app.infrastructure.database.session import crear_motor
from app.infrastructure.database.models.establecimiento_model import EstablecimientoModel
from app.schemas.establecimiento import EstablecimientoCreate
from app.services.catalogos import CatalogoService
from app.schemas.solicitud_intervencion import SolicitudIntervencionCreate
from app.services.respaldo_suna import extraer_id_suna, validar_png
from app.services.solicitud_intervencion_service import SolicitudIntervencionService


def png_sintetico():
    pixmap = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 5, 5), False)
    pixmap.clear_with(255)
    return pixmap.tobytes("png")


class RespaldoSunaTest(unittest.TestCase):
    def test_nombre_normal_sufijo_y_nombres_invalidos(self):
        for nombre in ("SUNA_12345.png", "SUNA_12345 (1).png", "SUNA_12345 (23).png"):
            self.assertEqual("12345", extraer_id_suna(nombre))
        for nombre in ("12345.png", "SUNA_12345 (x).png", "SUNA_12345.png.exe", "../SUNA_12345.png"):
            with self.subTest(nombre=nombre), self.assertRaises(ValueError):
                extraer_id_suna(nombre)

    def test_png_real_y_corrupcion(self):
        png = png_sintetico()
        validar_png(png)
        for malo in (b"no png", png[:-1], png + b"x", png[:45] + bytes([png[45] ^ 1]) + png[46:]):
            with self.subTest(tamano=len(malo)), self.assertRaises(ValueError):
                validar_png(malo)


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class RespaldoSunaPostgresTest(unittest.TestCase):
    def test_concurrencia_y_recuperacion_con_nueva_conexion(self):
        url = get_database_url()
        motor = crear_motor(url, escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        factory = sessionmaker(bind=motor)
        repo = PostgresSolicitudIntervencionRepository(factory)
        id_suna = str(uuid4().int % 10**19).zfill(19)
        numeros = [f"SI01C-{uuid4()}" for _ in range(3)]
        escuela = CatalogoService(factory).crear_establecimiento(EstablecimientoCreate(
            clave_provincial=f"SI01C-{uuid4()}", nombre_completo="Escuela ficticia",
            nombre_abreviado="EP ficticia", tipo="EP",
        ))
        png = png_sintetico()
        nombre = f"SUNA_{id_suna} (1).png"

        def alta(numero, nombre_respaldo=nombre):
            try:
                return SolicitudIntervencionService(repo).crear(
                    SolicitudIntervencionCreate(
                        numero_solicitud=numero, procedencia="SUNA", id_suna=id_suna,
                        fecha_ingreso=date.today(), establecimiento="EP ficticia", establecimiento_id=escuela.id,
                        solicitante="Agente ficticio", motivo="Verificación", prioridad="Normal",
                    ), respaldo=(nombre_respaldo, png), usuario="Secretaría de prueba",
                )
            except NumeroSolicitudDuplicadoError:
                return None

        try:
            with self.assertRaises(DataError):
                alta(numeros[2], "x" * 65)
            self.assertEqual([], repo.listar(id_suna=id_suna, procedencia="SUNA"))
            with ThreadPoolExecutor(max_workers=2) as pool:
                resultados = [r for r in pool.map(alta, numeros[:2]) if r is not None]
            self.assertEqual(1, len(resultados))
            motor.dispose()
            nueva_sesion = SolicitudIntervencionService(PostgresSolicitudIntervencionRepository(sessionmaker(bind=motor)))
            [recuperada] = nueva_sesion.listar(id_suna=id_suna, procedencia="SUNA")
            self.assertEqual("Secretaría de prueba", recuperada.usuario_ingreso)
            self.assertEqual(escuela.id, recuperada.establecimiento_id)
            self.assertEqual((nombre, png), nueva_sesion.obtener_respaldo(recuperada.id_solicitud))
        finally:
            with factory.begin() as sesion:
                sesion.execute(delete(SolicitudIntervencionModel).where(
                    SolicitudIntervencionModel.numero_solicitud.in_(numeros)
                ))
                sesion.execute(delete(EstablecimientoModel).where(EstablecimientoModel.id == escuela.id))
