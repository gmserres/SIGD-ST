import unittest
from datetime import date, datetime
from decimal import Decimal

import app.main  # registra todos los modelos en metadata
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.domain.roles import RolUsuario
from app.domain.estados import EstadoExpediente
from app.domain.expediente import Expediente
from app.domain.finalizacion_expediente import ExpedienteTerminalError
from app.infrastructure.database.base import Base
from app.infrastructure.database.models.contratacion_model import ContratacionModel, IdentificacionOPModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.parametros_model import ParametrosInstitucionalesModel
from app.infrastructure.database.models.proveedor_model import ProveedorModel
from app.schemas.analisis_op import AnalisisOPRead
from app.schemas.auth import UsuarioRead
from app.schemas.contratacion import (
    ContratacionCreate, IdentificacionOPCreate, ModificacionContractualCreate,
)
from app.services.contrataciones import ContratacionConflictoError, ContratacionesService
from app.infrastructure.database.repositories.expediente_postgres_repository import PostgresExpedienteRepository


def analisis(*, cuit="20123456786", importe="50.00", numero="2026-1", razon="Proveedor SA"):
    return AnalisisOPRead(
        expediente_id="EXP-1", documento_op_id="DOC-000001", modo="TEST", op_detectada=True,
        proveedor=razon, cuit=cuit, fondo="FONDO_COMPENSADOR", orden_pago="OP 1/2026",
        liquidacion=numero, fecha_op="2026-01-01", importe_bruto=float(importe), importe_neto=45.0,
        valor_uc=None, norma_uc=None, cantidad_uc=None, procedimiento=None, articulo=None,
        inciso=None, encuadre_legal=None, documentos_comerciales=[], retenciones=[],
        validaciones=[], advertencias=[], faltantes=[],
    )


class IntegridadContractualFCTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite+pysqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.factory = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.service = ContratacionesService(self.factory)
        self.actor = UsuarioRead(
            id="user-1", nombre="Responsable", email="r@ce.local",
            rol=RolUsuario.SECRETARIO_TECNICO, activo=True, creado_en=datetime(2026, 1, 1),
        )
        with self.factory() as session:
            session.add_all([
                ParametrosInstitucionalesModel(
                    id=1, ejercicio=2026, organismo="Prueba", codigo_distrito="033",
                    distrito="Prueba", localidad="Prueba", provincia="Buenos Aires",
                    dependencia="Prueba", moneda="ARS", zona_horaria="America/Argentina/Buenos_Aires",
                ),
                ExpedienteModel(
                    id="EXP-1", numero_interno="1/2026", tipo_tramite="FONDO_COMPENSADOR",
                    estado="BORRADOR", creado=datetime(2026, 1, 1),
                ),
                ProveedorModel(
                    id_proveedor="123e4567-e89b-12d3-a456-426614174000",
                    cuit="20123456786", razon_social="Proveedor SA", activo=True,
                ),
            ])
            session.commit()
        self.contratacion = self.service.crear(
            "EXP-1",
            ContratacionCreate(
                proveedor_id="123e4567-e89b-12d3-a456-426614174000",
                objeto="Servicio", importe_contratado=Decimal("100.00"), fecha=date(2026, 1, 1),
            ),
            self.actor,
        )
        with self.factory() as session:
            session.add(DocumentoModel(
                expediente_id="EXP-1", tipo="OP", nombre_archivo="op.pdf", ruta="storage/op.pdf",
                fecha_carga=datetime(2026, 1, 2), contratacion_id=self.contratacion.id,
            ))
            session.commit()

    def tearDown(self):
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def _registrar_analisis(self, documento_id, resultado):
        return self.service.registrar_analisis_op(
            "EXP-1", documento_id, resultado, self.actor,
        )

    def _documento_de_otro_expediente(self, fondo):
        with self.factory.begin() as session:
            cantidad = len(session.scalars(select(ExpedienteModel)).all())
            expediente = f"EXP-{cantidad + 1}"
            session.add(ExpedienteModel(
                id=expediente, numero_interno=f"{cantidad + 1}/2026", tipo_tramite=fondo,
                estado="BORRADOR", creado=datetime(2026, 1, 1),
            ))
            session.flush()
            documento = DocumentoModel(
                expediente_id=expediente, tipo="OP", nombre_archivo="liquidacion.pdf",
                ruta="storage/liquidacion.pdf", fecha_carga=datetime(2026, 1, 2),
                estado_op="PENDIENTE_IDENTIFICACION",
            )
            session.add(documento)
            session.flush()
            return expediente, documento.id

    def test_unicidad_transversal_y_sustitucion_en_otro_expediente(self):
        self._registrar_analisis("DOC-000001", analisis())
        expediente, documento = self._documento_de_otro_expediente("FONDO_COMPENSADOR")
        with self.assertRaisesRegex(ContratacionConflictoError, "expediente 1/2026"):
            self.service.registrar_analisis_op(expediente, documento, analisis(numero="1/2026"), self.actor)

        self.service.invalidar_op("DOC-000001", "Documento cargado por error", self.actor)
        self.service.registrar_analisis_op(expediente, documento, analisis(numero="2026-00001"), self.actor)
        with self.factory() as session:
            reemplazo = session.scalar(select(DocumentoModel).where(DocumentoModel.expediente_id == expediente))
            self.assertEqual(reemplazo.numero_op, "2026-1")
            self.assertEqual(reemplazo.liquidacion_original, "2026-00001")
            self.assertEqual(reemplazo.sustituye_liquidacion_secuencia, 1)
            self.assertEqual(session.get(DocumentoModel, 1).estado_op, "INVALIDADA")
        self.assertEqual(self.service.listar("EXP-1")[0].importe_op_validas, Decimal("0.00"))

    def test_identidad_fc_independiente_por_ejercicio_y_numero(self):
        self._registrar_analisis("DOC-000001", analisis())
        for fondo, numero in (
            ("FONDO_COMPENSADOR", "2027-1"), ("FONDO_COMPENSADOR", "2026-2"),
        ):
            with self.subTest(fondo=fondo, numero=numero):
                expediente, documento = self._documento_de_otro_expediente(fondo)
                self.service.registrar_analisis_op(expediente, documento, analisis(numero=numero), self.actor)

    def test_analisis_no_incorpora_liquidaciones_de_circuitos_pendientes(self):
        for fondo in ("CUFP", "SAE", "FP", "OTRO"):
            with self.subTest(fondo=fondo):
                expediente, documento = self._documento_de_otro_expediente(fondo)
                with self.assertRaisesRegex(ContratacionConflictoError, "solo está implementado"):
                    self.service.registrar_analisis_op(expediente, documento, analisis(), self.actor)
                with self.factory() as session:
                    registrado = session.scalar(select(DocumentoModel).where(DocumentoModel.expediente_id == expediente))
                    self.assertIsNone(registrado.numero_op)
                    self.assertIsNone(registrado.importe_bruto_op)

    def test_analisis_rechaza_estados_terminales_sin_persistir_datos(self):
        for estado in ("CERRADO", "ARCHIVADO", "DESISTIDO"):
            with self.subTest(estado=estado):
                with self.factory.begin() as session:
                    expediente = session.scalar(select(ExpedienteModel))
                    expediente.estado = estado
                    expediente.fecha_cierre = date(2026, 1, 2) if estado == "CERRADO" else None
                    expediente.registrado_cierre_en = datetime(2026, 1, 2) if estado == "CERRADO" else None
                    expediente.usuario_registro_cierre = "prueba" if estado == "CERRADO" else None
                    expediente.fecha_desistimiento = date(2026, 1, 2) if estado == "DESISTIDO" else None
                    expediente.registrado_desistimiento_en = datetime(2026, 1, 2) if estado == "DESISTIDO" else None
                    expediente.usuario_registro_desistimiento = "prueba" if estado == "DESISTIDO" else None
                    expediente.motivo_desistimiento = "prueba" if estado == "DESISTIDO" else None
                with self.assertRaises(ExpedienteTerminalError):
                    self._registrar_analisis("DOC-000001", analisis())
                with self.factory() as session:
                    documento = session.scalar(select(DocumentoModel))
                    self.assertIsNone(documento.numero_op)
                    self.assertIsNone(documento.importe_bruto_op)
                    self.assertIsNone(session.scalar(select(IdentificacionOPModel)))

    def test_analisis_persiste_bruto_cuit_y_advierte_razon_social(self):
        warning = self._registrar_analisis("DOC-000001", analisis(razon="Otra razón"))
        self.assertIn("razón social", warning)
        with self.factory() as session:
            op = session.scalar(select(DocumentoModel).where(DocumentoModel.secuencia == 1))
            self.assertEqual(Decimal("50.00"), op.importe_bruto_op)
            self.assertEqual("20123456786", op.cuit_op)
            self.assertEqual("2026-1", op.numero_op)
            from app.infrastructure.database.mappers.documento_mapper import a_schema
            documento = a_schema(op)
            self.assertEqual(self.contratacion.id, documento.contratacion_id)
            self.assertEqual(Decimal("50.00"), documento.importe_bruto_op)

    def test_cuit_diferente_bloquea(self):
        with self.assertRaises(ContratacionConflictoError):
            self._registrar_analisis("DOC-000001", analisis(cuit="20987654321"))

    def test_diagnostico_deterministico_bloquea_cuit_sin_persistir(self):
        bloqueos, _ = self.service.diagnosticar_analisis_op(
            "EXP-1", "DOC-000001", analisis(cuit="20987654321")
        )
        self.assertTrue(any("CUIT" in mensaje for mensaje in bloqueos))
        with self.factory() as session:
            documento = session.get(DocumentoModel, 1)
            self.assertIsNone(documento.cuit_op)
            self.assertIsNone(documento.importe_bruto_op)

    def test_diagnostico_deterministico_detecta_exceso_y_duplicidad(self):
        bloqueos, _ = self.service.diagnosticar_analisis_op(
            "EXP-1", "DOC-000001", analisis(importe="120")
        )
        self.assertTrue(any("superaría" in mensaje for mensaje in bloqueos))
        with self.factory() as session:
            session.add(DocumentoModel(
                expediente_id="EXP-1", tipo="OP", nombre_archivo="op2.pdf",
                ruta="storage/op2.pdf", fecha_carga=datetime(2026, 1, 3),
                numero_op="2026-1", liquidacion_distrito="033", liquidacion_fondo="FONDO_COMPENSADOR",
                liquidacion_original="2026-1",
            ))
            session.commit()
        bloqueos, _ = self.service.diagnosticar_analisis_op(
            "EXP-1", "DOC-000001", analisis()
        )
        self.assertTrue(any("ya está vigente" in mensaje.lower() for mensaje in bloqueos))

    def test_diagnostico_exige_identificacion_y_advierte_razon_social(self):
        bloqueos, advertencias = self.service.diagnosticar_analisis_op(
            "EXP-1", "DOC-000001", analisis(numero=None, razon="Nombre alternativo")
        )
        self.assertTrue(any("número confiable" in mensaje for mensaje in bloqueos))
        self.assertTrue(any("razón social" in mensaje for mensaje in advertencias))

    def test_diagnostico_no_regulariza_implicitamente_op_pendiente(self):
        with self.factory() as session:
            documento = session.get(DocumentoModel, 1)
            documento.estado_op = "PENDIENTE_IDENTIFICACION"
            session.commit()
        bloqueos, _ = self.service.diagnosticar_analisis_op(
            "EXP-1", "DOC-000001", analisis(numero="2026-62")
        )
        self.assertTrue(any("regularización explícita" in mensaje for mensaje in bloqueos))

    def test_acumulado_no_supera_importe_contratado(self):
        self._registrar_analisis("DOC-000001", analisis(importe="70"))
        with self.factory() as session:
            session.add(DocumentoModel(
                expediente_id="EXP-1", tipo="OP", nombre_archivo="op2.pdf", ruta="storage/op2.pdf",
                fecha_carga=datetime(2026, 1, 3), contratacion_id=self.contratacion.id,
                importe_bruto_op=Decimal("20"), cuit_op="20123456786", numero_op="2026-2",
            ))
            session.commit()
        with self.assertRaises(ContratacionConflictoError):
            self._registrar_analisis("DOC-000001", analisis(importe="90"))

    def test_numero_op_duplicado_bloquea(self):
        self._registrar_analisis("DOC-000001", analisis())
        with self.factory() as session:
            session.add(DocumentoModel(
                expediente_id="EXP-1", tipo="OP", nombre_archivo="op2.pdf", ruta="storage/op2.pdf",
                fecha_carga=datetime(2026, 1, 3), contratacion_id=self.contratacion.id,
            ))
            session.commit()
        with self.assertRaises(ContratacionConflictoError):
            self._registrar_analisis("DOC-000002", analisis())

    def test_regularizacion_historica_asocia_op_explicitamente_con_auditoria(self):
        with self.factory() as session:
            documento = session.get(DocumentoModel, 1)
            documento.contratacion_id = None
            session.commit()
        warning = self.service.asociar_op_historica(
            "EXP-1", "DOC-000001", self.contratacion.id, analisis(), self.actor,
        )
        self.assertIsNone(warning)
        with self.factory() as session:
            documento = session.get(DocumentoModel, 1)
            self.assertEqual(self.contratacion.id, documento.contratacion_id)
            self.assertEqual(self.actor.id, documento.asociada_por)
            self.assertIsNotNone(documento.asociada_en)
            self.assertEqual(Decimal("50.00"), documento.importe_bruto_op)

    def test_reduccion_no_puede_bajar_del_acumulado(self):
        self._registrar_analisis("DOC-000001", analisis(importe="60"))
        with self.assertRaises(ContratacionConflictoError):
            self.service.modificar(self.contratacion.id, ModificacionContractualCreate(
                importe_nuevo=Decimal("59"), motivo="Reducción",
            ), self.actor)

    def test_historial_contractual_expone_motivo_importes_fecha_y_usuario(self):
        self.service.modificar(self.contratacion.id, ModificacionContractualCreate(
            importe_nuevo=Decimal("120"), motivo="Ampliación aprobada",
        ), self.actor)
        historial = self.service.historial(self.contratacion.id)
        self.assertEqual(1, len(historial))
        self.assertEqual(Decimal("100.00"), historial[0].importe_anterior)
        self.assertEqual(Decimal("120.00"), historial[0].importe_nuevo)
        self.assertEqual("Ampliación aprobada", historial[0].motivo)
        self.assertEqual(self.actor.id, historial[0].usuario_id)

    def test_op_invalidada_se_excluye_del_acumulado(self):
        self._registrar_analisis("DOC-000001", analisis(importe="80"))
        self.service.invalidar_op("DOC-000001", "Carga errónea", self.actor)
        creado = self.service.crear("EXP-1", ContratacionCreate(
            proveedor_id="123e4567-e89b-12d3-a456-426614174000", objeto="Servicio adicional",
            importe_contratado=Decimal("100"), fecha=date(2026, 1, 1),
        ), self.actor)
        # La contratación invalida no afecta su resumen de importes.
        self.assertEqual(Decimal("0.00"), creado.importe_op_validas)

    def test_alta_de_expediente_y_contrataciones_es_atomica(self):
        repo = PostgresExpedienteRepository(self.factory)
        expediente = Expediente(
            id="EXP-ATOMIC", numero_interno="2/2026", numero_gdeba=None,
            solicitud_intervencion_id=None, decision_administrativa_id=None,
            configuracion_uc_id=None, id_suna=None, tipo_tramite="FONDO_COMPENSADOR",
            estado=EstadoExpediente.BORRADOR, establecimiento=None, objeto=None,
            numero_disposicion=None, creado=datetime(2026, 1, 1),
        )
        buena = ContratacionCreate(
            proveedor_id="123e4567-e89b-12d3-a456-426614174000", objeto="Contrato válido",
            importe_contratado=Decimal("10"), fecha=date(2026, 1, 1),
        )
        mala = buena.model_copy(update={"proveedor_id": "123e4567-e89b-12d3-a456-426614174099"})
        with self.assertRaises(ValueError):
            repo.crear_contrataciones(expediente, [buena, mala], self.actor.id)
        with self.factory() as session:
            self.assertIsNone(session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == "EXP-ATOMIC")))
            self.assertEqual(0, len(session.scalars(select(ContratacionModel).where(ContratacionModel.expediente_id == "EXP-ATOMIC")).all()))

    def test_cierre_rechaza_op_sin_asociacion_contractual_en_expediente_con_contratos(self):
        from app.infrastructure.database.persistence.finalizacion_expediente_postgres import PostgresFinalizacionExpedientePersistence
        with self.factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == "EXP-1"))
            expediente.estado = EstadoExpediente.VALIDADO.value
            op = session.get(DocumentoModel, 1)
            op.contratacion_id = None
            op.importe_bruto_op = Decimal("10")
            op.cuit_op = "20123456786"
            session.commit()
            resultado = PostgresFinalizacionExpedientePersistence(self.factory)._evaluar_cierre(session, expediente)
        self.assertFalse(resultado.habilitado)
        self.assertEqual("ECONOMIA_INCONSISTENTE", resultado.estado)

    def test_cierre_controla_el_limite_de_cada_contratacion(self):
        from app.infrastructure.database.persistence.finalizacion_expediente_postgres import PostgresFinalizacionExpedientePersistence
        otra = self.service.crear("EXP-1", ContratacionCreate(
            proveedor_id="123e4567-e89b-12d3-a456-426614174000", objeto="Segundo contrato",
            importe_contratado=Decimal("100"), fecha=date(2026, 1, 1),
        ), self.actor)
        with self.factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == "EXP-1"))
            expediente.estado = EstadoExpediente.VALIDADO.value
            primera = session.get(DocumentoModel, 1)
            primera.contratacion_id = self.contratacion.id
            primera.importe_bruto_op = Decimal("110")
            primera.cuit_op = "20123456786"
            segunda = DocumentoModel(
                expediente_id="EXP-1", tipo="OP", nombre_archivo="op2.pdf", ruta="storage/op2.pdf",
                fecha_carga=datetime(2026, 1, 3), contratacion_id=otra.id,
                importe_bruto_op=Decimal("10"), cuit_op="20123456786", numero_op="2026-2",
            )
            session.add(segunda)
            session.flush()
            resultado = PostgresFinalizacionExpedientePersistence(self.factory)._evaluar_cierre(session, expediente)
        self.assertFalse(resultado.habilitado)
        self.assertEqual("ECONOMIA_INCONSISTENTE", resultado.estado)

    def test_expediente_historico_sin_contrataciones_no_infiere_importe(self):
        with self.factory() as session:
            op = session.get(DocumentoModel, 1)
            op.contratacion_id = None
            session.delete(session.get(ContratacionModel, self.contratacion.id))
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == "EXP-1"))
            session.commit()
        self._registrar_analisis("DOC-000001", analisis(importe="42"))
        resultado = self.service.economia_expediente("EXP-1")
        with self.factory() as session:
            op = session.get(DocumentoModel, 1)
            self.assertEqual(Decimal("42.00"), op.importe_bruto_op)
            self.assertEqual("20123456786", op.cuit_op)
        self.assertFalse(resultado.tiene_contrataciones_registradas)
        self.assertEqual(Decimal("0"), resultado.importe_contratado)

    def test_economia_separa_op_incorporada_de_formalizada(self):
        from app.infrastructure.database.models.disposicion_model import DisposicionModel
        self._registrar_analisis("DOC-000001", analisis(importe="50"))
        with self.factory() as session:
            session.add(DisposicionModel(
                id_disposicion="123e4567-e89b-12d3-a456-426614174001",
                expediente_id="EXP-1", configuracion_uc_id="CONFIG-1",
                numero_disposicion="DISP-1", fecha_emision=datetime(2026, 1, 3),
                fondo_interviniente="FONDO_COMPENSADOR", numero_op="2026-1",
                numero_liquidacion=None, proveedor="Proveedor SA", cuit="20123456786",
                importe=Decimal("50"), objeto="Servicio", establecimiento="Escuela",
                valor_uc_aplicado=Decimal("1"), cantidad_uc=Decimal("50"),
                procedimiento_contratacion="Directa", norma_uc="Norma",
                texto_emitido="Texto", ruta_docx="storage/disposicion.docx",
                documento_op_secuencia=1, fecha_formalizacion=date(2026, 1, 4),
                usuario_registro_formalizacion="user-1", registrado_formalizacion_en=datetime(2026, 1, 4),
            ))
            session.commit()
        contratacion = self.service.listar("EXP-1")[0]
        expediente = self.service.economia_expediente("EXP-1")
        self.assertEqual(Decimal("50.00"), contratacion.importe_op_validas)
        self.assertEqual(Decimal("50.00"), contratacion.importe_op_formalizadas)
        self.assertEqual(Decimal("50.00"), expediente.importe_op_formalizadas)

    def test_op_sin_numero_queda_pendiente_fuera_del_acumulado_y_se_audita_al_regularizar(self):
        warning = self._registrar_analisis("DOC-000001", analisis(numero=None, importe="50"))
        self.assertIn("No se identificó un número", warning)
        self.assertEqual(Decimal("0.00"), self.service.listar("EXP-1")[0].importe_op_validas)
        with self.factory() as session:
            op = session.get(DocumentoModel, 1)
            self.assertEqual("PENDIENTE_IDENTIFICACION", op.estado_op)
            self.assertIsNone(op.numero_op)
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == "EXP-1"))
            expediente.estado = EstadoExpediente.VALIDADO.value
            from app.infrastructure.database.persistence.finalizacion_expediente_postgres import PostgresFinalizacionExpedientePersistence
            cierre = PostgresFinalizacionExpedientePersistence(self.factory)._evaluar_cierre(session, expediente)
            self.assertFalse(cierre.habilitado)
            self.assertEqual("ECONOMIA_INCONSISTENTE", cierre.estado)
            self.assertEqual("OP_SIN_IDENTIFICAR", cierre.op_pendientes[0].causa)

        self._registrar_analisis("DOC-000001", analisis(numero="2026-1", importe="50"))
        with self.factory() as session:
            op = session.get(DocumentoModel, 1)
            historial = session.scalars(select(IdentificacionOPModel)).all()
            self.assertEqual("VIGENTE", op.estado_op)
            self.assertEqual("2026-1", op.numero_op)
            self.assertEqual(1, len(historial))
            self.assertEqual(self.actor.id, historial[0].usuario_id)
            self.assertEqual("2026-1", historial[0].numero_nuevo)

    def test_regularizacion_manual_transcribe_desde_original_y_registra_motivo(self):
        self._registrar_analisis("DOC-000001", analisis(numero=None, importe="50"))
        documento = self.service.regularizar_identificacion_op(
            "EXP-1", "DOC-000001",
            IdentificacionOPCreate(
                numero_op="2026-0001",
                motivo="Número cotejado con el documento original escaneado.",
                verificado_documento_original=True,
            ),
            self.actor,
        )
        self.assertEqual("2026-1", documento.numero_op)
        self.assertEqual("2026-0001", documento.liquidacion_original)
        self.assertEqual("VIGENTE", documento.estado_op)
        with self.factory() as session:
            historial = session.scalar(select(IdentificacionOPModel))
            self.assertEqual("TRANSCRIPCION_VERIFICADA", historial.metodo)
            self.assertEqual("Número cotejado con el documento original escaneado.", historial.motivo)
            self.assertEqual(self.actor.id, historial.usuario_id)


class EndpointBypassTest(unittest.TestCase):
    def test_alta_fc_manual_rechaza_expediente_sin_contrataciones(self):
        from fastapi import HTTPException
        from app.api.expedientes import crear_expediente
        from app.schemas.expediente import ExpedienteCreate
        with self.assertRaises(HTTPException) as raised:
            crear_expediente(ExpedienteCreate(numero_interno="4/2026"), None)
        self.assertEqual(422, raised.exception.status_code)

    def test_campos_de_auditoria_de_asociacion_no_son_escribibles_por_cliente(self):
        from app.schemas.documento import DocumentoCreate, DocumentoRead
        self.assertNotIn("asociada_en", DocumentoCreate.model_fields)
        self.assertNotIn("asociada_por", DocumentoCreate.model_fields)
        self.assertIn("asociada_en", DocumentoRead.model_fields)
        self.assertIn("asociada_por", DocumentoRead.model_fields)

    def test_op_nueva_no_puede_cargarse_sin_contratacion(self):
        from app.infrastructure.database.persistence.cargar_op_postgres import PostgresCargarOPPersistence
        from app.schemas.documento import DocumentoCreate
        engine = create_engine("sqlite+pysqlite:///:memory:")
        Base.metadata.create_all(engine)
        factory = sessionmaker(bind=engine, expire_on_commit=False)
        try:
            with factory() as session:
                session.add(ExpedienteModel(
                    id="EXP-EMPTY", numero_interno="3/2026", tipo_tramite="FONDO_COMPENSADOR",
                    estado="BORRADOR", creado=datetime(2026, 1, 1),
                ))
                session.commit()
            with self.assertRaisesRegex(ValueError, "Debe asociar la Liquidación de Pago"):
                PostgresCargarOPPersistence(factory).guardar(
                    "EXP-EMPTY",
                    DocumentoCreate(tipo="OP", nombre_archivo="op.pdf", ruta="storage/op.pdf"),
                    datetime(2026, 1, 2),
                )
        finally:
            Base.metadata.drop_all(engine)
            engine.dispose()

    def test_endpoint_metadata_rechaza_tipo_op(self):
        from fastapi import HTTPException
        from app.api.expedientes import agregar_documento
        from app.schemas.documento import DocumentoCreate
        with self.assertRaises(HTTPException) as raised:
            agregar_documento("EXP-1", DocumentoCreate(
                tipo="OP", nombre_archivo="op.pdf", ruta="storage/op.pdf",
            ))
        self.assertEqual(409, raised.exception.status_code)

    def test_upload_generico_rechaza_tipo_op(self):
        from fastapi import HTTPException
        from app.api.expedientes import subir_documento
        import asyncio
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(subir_documento("EXP-1", "OP", None, None))
        self.assertEqual(409, raised.exception.status_code)

class DisposicionAmbiguaHTTPTest(unittest.TestCase):
    def test_ambiguedad_legacy_se_traduce_a_conflicto(self):
        from fastapi import HTTPException
        from app.api.expedientes import _traducir_error_borrador
        from app.repositories.disposicion_repository import DisposicionExpedienteAmbiguoError

        result = _traducir_error_borrador(DisposicionExpedienteAmbiguoError("EXP-1"))
        self.assertIsInstance(result, HTTPException)
        self.assertEqual(409, result.status_code)


if __name__ == "__main__":
    unittest.main()
