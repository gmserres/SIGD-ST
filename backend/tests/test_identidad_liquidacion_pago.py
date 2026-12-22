import unittest
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateSchema, DropSchema

from app.core.database_safety import validate_test_database_url
from app.domain.liquidacion_pago import normalizar_liquidacion
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.parametros_model import ParametrosInstitucionalesModel
from app.infrastructure.database.session import crear_motor
from app.modules.documentos.extractor_datos import extraer_liquidacion, extraer_orden_pago
from app.services.contrataciones import ContratacionConflictoError, ContratacionesService


class IdentidadLiquidacionPagoTest(unittest.TestCase):
    def test_formatos_equivalentes_y_validacion(self):
        for valor in ("2026-62", "62/2026", "2026-00062"):
            self.assertEqual(normalizar_liquidacion(valor), "2026-62")
        for valor in ("OP 1/2026", "2026-0", "2026-62 / 63", None):
            self.assertIsNone(normalizar_liquidacion(valor))

    def test_separa_origen_ministerial_de_la_liquidacion(self):
        for numero in ("2026-00062", "62/2026", "2026-63"):
            texto = f"Liquidación de Pago Nro.: {numero}\nDatos del Pago\nOrden de Pago Nro.: OP 1/2026"
            self.assertEqual(extraer_liquidacion(texto), numero)
            self.assertEqual(extraer_orden_pago(texto), "OP 1/2026")

    def test_ausente_ambiguo_y_rotulos_repetidos(self):
        ministerial = "Orden de Pago Nro.: OP 1/2026"
        encabezado = "Liquidación de Pago Nro.:"
        self.assertIsNone(extraer_liquidacion(ministerial))
        self.assertIsNone(extraer_liquidacion(f"{encabezado} 2026-62\n{encabezado} 2026-63"))
        self.assertIsNone(extraer_liquidacion(f"{encabezado} 2026-62 / 63"))
        self.assertEqual(extraer_liquidacion(f"{encabezado}\n2026-62\n{encabezado} 62/2026"), "2026-62")


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class IdentidadLiquidacionConcurrenteTest(unittest.TestCase):
    def test_dos_expedientes_no_pueden_registrar_la_misma_liquidacion_vigente(self):
        url = validate_test_database_url(
            os.environ["SIGD_ST_TEST_DATABASE_URL"], require_writable_database=True,
        )
        engine = crear_motor(url, escrituras_de_prueba=True)
        self.addCleanup(engine.dispose)
        with engine.connect() as connection:
            self.assertEqual(connection.exec_driver_sql("select current_database(), current_user").one(),
                             ("sigdst_fc03_upgrade_test", "sigdst_fc03_test"))
        token = uuid4()
        esquema = f"b22_{token.hex}"
        with engine.begin() as connection:
            connection.execute(CreateSchema(esquema))
        self.addCleanup(self._eliminar_esquema, engine, esquema)
        aislado = engine.execution_options(schema_translate_map={None: esquema})
        Base.metadata.create_all(aislado)
        factory = sessionmaker(aislado)
        service = ContratacionesService(factory)
        ids = [f"LIQ-{token.hex[:24]}-{i}" for i in (1, 2)]
        numero = f"2026-{token.int % 10**18 or 1}"
        ahora = datetime(2026, 1, 1)
        with factory.begin() as session:
            session.add(ParametrosInstitucionalesModel(
                id=1, ejercicio=2026, organismo="Prueba", codigo_distrito="033",
                distrito="Prueba", localidad="Prueba", provincia="Prueba",
                dependencia="Prueba", moneda="ARS", zona_horaria="America/Argentina/Buenos_Aires",
            ))
            session.add_all([
                ExpedienteModel(id=id_, numero_interno=id_, tipo_tramite="FONDO_COMPENSADOR",
                                estado="BORRADOR", creado=ahora) for id_ in ids
            ])
            session.flush()
            session.add_all([
                DocumentoModel(expediente_id=id_, tipo="OP", nombre_archivo="liquidacion.pdf",
                               ruta="prueba/liquidacion.pdf", fecha_carga=ahora,
                               estado_op="PENDIENTE_IDENTIFICACION") for id_ in ids
            ])
        barrera = Barrier(2, timeout=10)

        def identificar(id_):
            try:
                with factory.begin() as session:
                    expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == id_).with_for_update())
                    documento = session.scalar(select(DocumentoModel).where(DocumentoModel.expediente_id == id_))
                    barrera.wait()
                    service._fijar_liquidacion(session, expediente, documento, numero, numero)
                    documento.estado_op = "VIGENTE"
            except ContratacionConflictoError as error:
                return str(error)
            return None

        with ThreadPoolExecutor(max_workers=2) as executor:
            resultados = list(executor.map(identificar, ids))
        self.assertEqual(resultados.count(None), 1)
        ganador = ids[resultados.index(None)]
        self.assertIn(ganador, next(error for error in resultados if error))
        with factory.begin() as session:
            for distrito, fondo in (
                ("034", "FONDO_COMPENSADOR"), ("033", "CUFP"), ("033", "SAE"), ("033", "FP"), ("033", "OTRO"),
            ):
                session.get(ParametrosInstitucionalesModel, 1).codigo_distrito = distrito
                expediente = ExpedienteModel(
                    id=f"LIQ-{distrito}-{fondo}", numero_interno=f"{distrito}/2026",
                    tipo_tramite=fondo, estado="BORRADOR", creado=ahora,
                )
                session.add(expediente)
                session.flush()
                documento = DocumentoModel(
                    expediente_id=expediente.id, tipo="OP", nombre_archivo="liquidacion.pdf",
                    ruta="prueba/liquidacion.pdf", fecha_carga=ahora,
                    estado_op="PENDIENTE_IDENTIFICACION",
                )
                session.add(documento)
                session.flush()
                if fondo == "FONDO_COMPENSADOR":
                    service._fijar_liquidacion(session, expediente, documento, numero, numero)
                    documento.estado_op = "VIGENTE"
                else:
                    with self.assertRaisesRegex(ContratacionConflictoError, "solo está implementado"):
                        service._fijar_liquidacion(session, expediente, documento, numero, numero)
                    self.assertIsNone(documento.numero_op)
                    self.assertIsNone(documento.liquidacion_fondo)
                    if fondo == "CUFP":
                        # Referencia histórica sintética para probar el ámbito del índice, sin habilitar el circuito.
                        documento.numero_op = numero
                        documento.liquidacion_original = numero
                        documento.liquidacion_distrito = distrito
                        documento.liquidacion_fondo = fondo
                        documento.estado_op = "VIGENTE"
            ambitos = session.execute(select(
                DocumentoModel.liquidacion_distrito, DocumentoModel.liquidacion_fondo,
            ).where(DocumentoModel.numero_op == numero, DocumentoModel.estado_op == "VIGENTE")).all()
            self.assertCountEqual(ambitos, [
                ("033", "FONDO_COMPENSADOR"), ("034", "FONDO_COMPENSADOR"), ("033", "CUFP"),
            ])

    @staticmethod
    def _eliminar_esquema(engine, esquema):
        with engine.begin() as connection:
            connection.execute(DropSchema(esquema, cascade=True))
