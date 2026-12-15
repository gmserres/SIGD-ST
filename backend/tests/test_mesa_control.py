from datetime import date, datetime, timedelta, timezone
import os
import unittest
from uuid import uuid4
from unittest.mock import patch

from sqlalchemy import insert, select, func
from sqlalchemy.orm import sessionmaker

from app.core.settings import get_database_url
from app.infrastructure.database.models.decision_administrativa_model import DecisionAdministrativaModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.historial_expediente_model import HistorialExpedienteModel
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.session import crear_motor
from app.schemas.proxima_accion_expediente import ProximaAccionExpedienteRead
from app.services.mesa_control import MesaControlService


class Acciones:
    def derivar(self, exp):
        codigo, etiqueta = ("REVALIDAR_EXPEDIENTE", "Revalidar expediente") if exp.estado == "PENDIENTE_REVALIDACION" else (
            "REGULARIZAR_PROVEEDOR", "Regularizar proveedor",
        )
        return ProximaAccionExpedienteRead(
            expediente_id=exp.id, codigo=codigo, etiqueta=etiqueta,
            descripcion=etiqueta, prioridad=1,
        )


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere base PostgreSQL aislada")
class MesaControlPostgresTest(unittest.TestCase):
    def test_proyeccion_filtros_alertas_y_actividad_sin_escrituras(self):
        engine = crear_motor(get_database_url(), escrituras_de_prueba=True)
        self.addCleanup(engine.dispose)
        prefijo = "MC-" + uuid4().hex[:10]
        identificador_suna = str(uuid4().int % 10**18)
        hoy = date.today()
        with engine.connect() as conexion, conexion.begin() as transaction:
            mesa = MesaControlService(sessionmaker(bind=conexion, join_transaction_mode="rollback_only"), Acciones())
            base = mesa.consultar().indicadores
            pendiente, resuelta = str(uuid4()), str(uuid4())
            for sid in (pendiente, resuelta):
                conexion.execute(insert(SolicitudIntervencionModel.__table__).values(
                    id_solicitud=sid, numero_solicitud=f"{prefijo}-{sid[:8]}", procedencia="Mesa ficticia",
                    id_suna=identificador_suna, fecha_ingreso=hoy, establecimiento="Escuela ficticia",
                    solicitante="Prueba", motivo=f"Práctica {prefijo}", prioridad="ALTA", estado="REGISTRADA",
                ))
            conexion.execute(insert(DecisionAdministrativaModel.__table__).values(
                id_decision=str(uuid4()), solicitud_intervencion_id=resuelta, autoridad_decisora="Prueba",
                fecha_decision=hoy, resultado="Aprobar intervención", fundamento="Ensayo",
                usuario_registrante="Agente ficticio",
            ))
            for indice, estado in enumerate(("PENDIENTE_REVALIDACION", "VALIDADO", "ARCHIVADO", "DESISTIDO", "CERRADO")):
                finales = {}
                if estado == "DESISTIDO":
                    finales = dict(fecha_desistimiento=hoy, usuario_registro_desistimiento="Prueba",
                                   registrado_desistimiento_en=datetime.now(), motivo_desistimiento="Ensayo")
                if estado == "CERRADO":
                    finales = dict(fecha_cierre=hoy, usuario_registro_cierre="Prueba", registrado_cierre_en=datetime.now())
                conexion.execute(insert(ExpedienteModel.__table__).values(
                    id=f"{prefijo}-{indice}", numero_interno=f"{prefijo}-{indice}", tipo_tramite="FONDO_COMPENSADOR",
                    solicitud_intervencion_id=resuelta, estado=estado, creado=datetime.now() - timedelta(days=5),
                    objeto="Proyecto", **finales,
                ))
            conexion.execute(insert(DocumentoModel.__table__).values(
                expediente_id=f"{prefijo}-1", tipo="OP", nombre_archivo="sintetico.pdf", ruta="ficticia",
                fecha_carga=datetime.now(), estado_op="VIGENTE",
            ))
            evento = str(uuid4())
            conexion.execute(insert(HistorialExpedienteModel.__table__).values(
                id=evento, expediente_id=f"{prefijo}-2", accion="EXPEDIENTE_ARCHIVADO",
                usuario="Agente ficticio", registrado_en=datetime.now(timezone.utc).replace(tzinfo=None),
            ))

            with patch("app.services.mesa_control.LIMITE_RESUMEN", 1000):
                resultado = mesa.consultar(buscar=identificador_suna)
            self.assertEqual({"solicitudes": 1, "activos": 2, "validacion": 1, "disposiciones": 1},
                             {clave: resultado.indicadores[clave] - conteo for clave, conteo in base.items()})
            self.assertEqual([f"{prefijo}-0", f"{prefijo}-1", pendiente], [t.id for t in resultado.trabajos])
            for indicador, esperado in (("solicitudes", 1), ("activos", 2), ("validacion", 1), ("disposiciones", 1)):
                self.assertEqual(esperado, mesa.consultar(buscar=identificador_suna, indicador=indicador).total)
            self.assertEqual(1, mesa.consultar(buscar=f"practica {prefijo}", tipo="solicitud", prioridad="ALTA").total)
            self.assertEqual(1, len(mesa.consultar(buscar=identificador_suna, pagina=2, por_pagina=1).trabajos))
            self.assertFalse(mesa.consultar(buscar=uuid4().hex).trabajos)
            alertas = [a for a in resultado.alertas if a.id in {pendiente, f"{prefijo}-0", f"{prefijo}-1"}]
            self.assertEqual(["Bloqueo", "Inconsistencia", "Prioridad"], [a.categoria for a in alertas])
            self.assertTrue(any(a.evento_id == evento for a in resultado.actividad))
            conexion.execute(insert(DecisionAdministrativaModel.__table__).values(
                id_decision=str(uuid4()), solicitud_intervencion_id=pendiente, autoridad_decisora="Prueba",
                fecha_decision=hoy, resultado="Solicitar información adicional", fundamento="Ensayo",
                usuario_registrante="Agente ficticio",
            ))
            self.assertEqual(0, mesa.consultar(buscar=identificador_suna, indicador="solicitudes").total)
            self.assertEqual(1, conexion.scalar(select(func.count()).select_from(HistorialExpedienteModel).where(
                HistorialExpedienteModel.expediente_id == f"{prefijo}-2",
            )))
            transaction.rollback()
