import os
import unittest
from datetime import date
from uuid import uuid4

from sqlalchemy import delete, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.infrastructure.database.models.establecimiento_model import EstablecimientoModel
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.repositories.expediente_postgres_repository import PostgresExpedienteRepository
from app.infrastructure.database.repositories.solicitud_intervencion_postgres_repository import PostgresSolicitudIntervencionRepository
from app.infrastructure.database.session import crear_motor
from app.schemas.establecimiento import EstablecimientoCreate
from app.schemas.expediente import ExpedienteCreate
from app.schemas.solicitud_intervencion import SolicitudIntervencionCreate
from app.services.catalogos import CatalogoService
from app.services.expedientes import ExpedienteService
from app.services.solicitud_intervencion_service import SolicitudIntervencionService


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class ReferenciasEstablecimientosPostgresTest(unittest.TestCase):
    def test_referencias_en_altas_derivacion_y_preservacion_historica(self):
        motor = crear_motor(escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        conexion = motor.connect()
        self.addCleanup(conexion.close)
        transaccion = conexion.begin()
        self.addCleanup(transaccion.rollback)
        fabrica = sessionmaker(conexion, join_transaction_mode="create_savepoint")
        catalogo = CatalogoService(fabrica)
        prefijo = f"B12-{uuid4()}"
        datos = [
            EstablecimientoCreate(clave_provincial=f"{prefijo}-{n}", nombre_completo=f"Escuela ficticia {n}",
                                  nombre_abreviado=f"EP N° {n}", tipo="Escuela Primaria")
            for n in (761, 762)
        ]
        primero, segundo = (catalogo.crear_establecimiento(fila).id for fila in datos)
        solicitudes = SolicitudIntervencionService(PostgresSolicitudIntervencionRepository(fabrica))
        alta = SolicitudIntervencionCreate(
            numero_solicitud=f"{prefijo}-vinculada", procedencia="MANUAL", fecha_ingreso=date.today(),
            establecimiento="Texto del cliente", establecimiento_id=primero, solicitante="Prueba",
            motivo="Prueba", prioridad="Normal",
        )
        solicitud = solicitudes.crear(alta)
        anterior = solicitudes.crear(alta.model_copy(update={
            "numero_solicitud": f"{prefijo}-legacy", "establecimiento_id": None,
            "establecimiento": datos[0].nombre_abreviado,
        }))
        self.assertEqual((primero, "EP N° 761"), (solicitud.establecimiento_id, solicitud.establecimiento))
        self.assertIsNone(anterior.establecimiento_id)

        catalogo.modificar(primero, datos[0].model_copy(update={"nombre_abreviado": "EP N° 763"}))
        expedientes = ExpedienteService(PostgresExpedienteRepository(fabrica))
        derivado = expedientes.crear(ExpedienteCreate(
            numero_interno=f"{prefijo}-derivado", solicitud_intervencion_id=solicitud.id_solicitud,
        ))
        manual = expedientes.crear(ExpedienteCreate(
            numero_interno=f"{prefijo}-manual", establecimiento_ids=[primero, segundo, primero],
        ))
        self.assertEqual(([primero], "EP N° 761"), (derivado.establecimiento_ids, derivado.establecimiento))
        self.assertEqual(([primero, segundo], "EP N° 763 / EP N° 762"),
                         (manual.establecimiento_ids, manual.establecimiento))

        with self.assertRaises(IntegrityError), fabrica.begin() as sesion:
            sesion.execute(update(SolicitudIntervencionModel).where(
                SolicitudIntervencionModel.id_solicitud == solicitud.id_solicitud
            ).values(establecimiento_id=str(uuid4())))
        with self.assertRaises(IntegrityError), fabrica.begin() as sesion:
            sesion.execute(delete(EstablecimientoModel).where(EstablecimientoModel.id == primero))

        catalogo.cambiar_estado(primero, False)
        with self.assertRaisesRegex(ValueError, "activos"):
            solicitudes.crear(alta.model_copy(update={"numero_solicitud": f"{prefijo}-inactiva"}))
        with self.assertRaisesRegex(ValueError, "activos"):
            expedientes.crear(ExpedienteCreate(
                numero_interno=f"{prefijo}-rechazado", establecimiento_ids=[segundo, primero],
            ))
        with self.assertRaisesRegex(ValueError, "activos"):
            expedientes.crear(ExpedienteCreate(
                numero_interno=f"{prefijo}-rechazado", solicitud_intervencion_id=solicitud.id_solicitud,
            ))

        solicitudes = SolicitudIntervencionService(PostgresSolicitudIntervencionRepository(fabrica))
        expedientes = ExpedienteService(PostgresExpedienteRepository(fabrica))
        self.assertEqual(solicitud, solicitudes.obtener_por_id(solicitud.id_solicitud))
        self.assertEqual(derivado, expedientes.obtener(derivado.id))
        self.assertEqual(manual, expedientes.obtener(manual.id))
        self.assertIsNone(solicitudes.obtener_por_id(anterior.id_solicitud).establecimiento_id)
