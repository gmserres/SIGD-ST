from datetime import date, datetime, timedelta, timezone
import os
import unittest
from unittest.mock import Mock
from uuid import uuid4

from sqlalchemy import insert, select
from sqlalchemy.orm import sessionmaker

from app.core.settings import get_database_url
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.repositories.expediente_postgres_repository import PostgresExpedienteRepository
from app.infrastructure.database.repositories.solicitud_intervencion_postgres_repository import PostgresSolicitudIntervencionRepository
from app.infrastructure.database.session import crear_motor
from app.services.mesa_control import MesaControlService


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class OrdenBandejasPostgresTest(unittest.TestCase):
    def setUp(self):
        motor = crear_motor(get_database_url(), escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        self.conexion = motor.connect()
        self.addCleanup(self.conexion.close)
        transaccion = self.conexion.begin()
        self.addCleanup(transaccion.rollback)
        self.fabrica = sessionmaker(bind=self.conexion, join_transaction_mode="rollback_only")
        self.prefijo = f"B43-{uuid4().hex[:8]}"
        self.fecha = date.today() - timedelta(days=20)
        self.instante = datetime(2026, 12, 1, 14, tzinfo=timezone.utc)

    def solicitud(self, sufijo, creado, *, prioridad="NORMAL", dias=0):
        id_solicitud = str(uuid4())
        self.conexion.execute(insert(SolicitudIntervencionModel.__table__).values(
            id_solicitud=id_solicitud, numero_solicitud=f"{self.prefijo}-{sufijo}",
            procedencia="Prueba", fecha_ingreso=self.fecha + timedelta(days=dias),
            establecimiento=self.prefijo, solicitante="Prueba", motivo="Escenario B4.3",
            prioridad=prioridad, estado="REGISTRADA", creado=creado,
        ))
        return id_solicitud

    def test_solicitudes_con_fecha_administrativa_invertida_empates_y_altas_sin_fecha(self):
        anterior = self.solicitud("99", self.instante, dias=10)
        reciente = self.solicitud("01", self.instante + timedelta(hours=1), dias=-10)
        empate = self.solicitud("02", self.instante + timedelta(hours=1), dias=-20)
        historica = self.solicitud("00", None, dias=12)
        repo = PostgresSolicitudIntervencionRepository(self.fabrica)
        def ids():
            return [item.id_solicitud for item in repo.listar(establecimiento=self.prefijo, estado="REGISTRADA")]
        esperados = [*sorted((reciente, empate), reverse=True), anterior, historica]
        self.assertEqual(ids(), esperados)
        editada = repo.obtener_por_id(anterior)
        editada.fecha_ingreso = self.fecha - timedelta(days=100)
        repo.guardar(editada)
        self.assertEqual(ids(), esperados)

    def test_alta_nueva_recibe_fecha_de_base_sin_usar_el_dia_administrativo(self):
        # INSERT sin la columna: debe funcionar también para consumidores de SQL directo.
        nuevo = str(uuid4())
        self.conexion.execute(insert(SolicitudIntervencionModel.__table__).values(
            id_solicitud=nuevo, numero_solicitud=f"{self.prefijo}-NEW", procedencia="Prueba",
            fecha_ingreso=date(2000, 1, 1), establecimiento=self.prefijo, solicitante="Prueba",
            motivo="Prueba", prioridad="NORMAL", estado="REGISTRADA",
        ))
        creado = self.conexion.scalar(select(SolicitudIntervencionModel.creado).where(
            SolicitudIntervencionModel.id_solicitud == nuevo,
        ))
        self.assertIsNotNone(creado)
        self.assertGreater(creado.year, 2000)

    def test_expedientes_ordenan_por_creacion_y_usen_secuencia_solo_para_desempatar(self):
        for sufijo, dias in (("99", 1), ("02", 0), ("01", 1)):
            self.conexion.execute(insert(ExpedienteModel.__table__).values(
                id=f"{self.prefijo}-{sufijo}", numero_interno=f"{sufijo}/2025", tipo_tramite="FONDO_COMPENSADOR",
                estado="VALIDADO", creado=self.instante.replace(tzinfo=None) + timedelta(days=dias),
            ))
        repo = PostgresExpedienteRepository(self.fabrica)
        self.assertEqual([item.id for item in repo.listar() if item.id.startswith(self.prefijo)],
                         [f"{self.prefijo}-{sufijo}" for sufijo in ("01", "99", "02")])

    def test_mesa_ordena_todo_el_resultado_antes_de_paginar_y_conserva_orden_manual(self):
        urgente = self.solicitud("Z", self.instante - timedelta(days=3), prioridad="URGENTE")
        anterior = self.solicitud("99", self.instante, dias=5)
        reciente = self.solicitud("01", self.instante + timedelta(hours=1), dias=-10)
        empate = self.solicitud("02", self.instante + timedelta(hours=1), dias=-5)
        sin_fecha = self.solicitud("00", None, dias=-100)
        acciones = Mock()
        acciones.derivar.return_value.codigo = "CONSULTAR_HISTORIAL"
        mesa = MesaControlService(self.fabrica, acciones)
        filtros = dict(buscar=self.prefijo, tipo="solicitud", por_pagina=2)
        primera = mesa.consultar(**filtros)
        segunda = mesa.consultar(**filtros, pagina=2)
        tercera = mesa.consultar(**filtros, pagina=3)
        self.assertEqual(primera.total, 5)
        self.assertEqual([t.id for t in primera.trabajos + segunda.trabajos + tercera.trabajos],
                         [urgente, *sorted((reciente, empate)), anterior, sin_fecha])
        anterior_manual = mesa.consultar(**filtros, prioridad="NORMAL", orden="antiguos")
        self.assertEqual(anterior_manual.trabajos[0].id, sin_fecha)
