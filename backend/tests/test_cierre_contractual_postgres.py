from app.infrastructure.database.persistence.emitir_disposicion_postgres import PostgresEmitirDisposicionPersistence
"""HTTP regressions for contractual closure on the isolated PostgreSQL test DB."""
import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
import unittest
from datetime import date, datetime
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

from fastapi import Request
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.api import expedientes as api_expedientes
from app.core.actor_context import establecer_actor
from app.core.database_safety import validate_test_database_url
from app.core.security import autorizar_operacion
from app.core.security import requerir_responsable_contractual, usuario_actual
from app.domain.roles import RolUsuario
from app.schemas.auth import UsuarioRead
from app.infrastructure.database.persistence.finalizacion_expediente_postgres import (
    PostgresFinalizacionExpedientePersistence,
)
from app.repositories.finalizacion_expediente_persistence import FinalizacionExpedienteError
from app.infrastructure.database.persistence.registrar_archivo_postgres import (
    PostgresRegistrarArchivoPersistence,
)
from app.infrastructure.database.persistence.registrar_firma_postgres import (
    PostgresRegistrarFirmaPersistence,
)
from app.infrastructure.database.session import crear_motor
from app.main import app
from app.services.finalizacion_expediente import FinalizacionExpedienteService
from app.services.historial import historial_service
from app.services.registro_archivo import RegistroArchivoService
from app.services.registro_firma import RegistroFirmaService
from app.infrastructure.database.repositories.historial_expediente_postgres_repository import (
    PostgresHistorialExpedienteRepository,
)


ENABLED = os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1"


@unittest.skipUnless(ENABLED, "requiere PostgreSQL aislado y habilitación explícita")
class CierreContractualHttpPostgresTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        value = os.environ["SIGD_ST_TEST_DATABASE_URL"]
        validate_test_database_url(value, require_writable_database=True)
        url = make_url(value)
        if url.database != "sigdst_fc03_upgrade_test" or url.username != "sigdst_fc03_test":
            raise AssertionError("Destino/rol PostgreSQL no autorizados para estas pruebas")
        cls.engine = crear_motor(url, escrituras_de_prueba=True)
        with cls.engine.connect() as connection:
            assert connection.exec_driver_sql(
                "select current_user, current_database()"
            ).one() == ("sigdst_fc03_test", "sigdst_fc03_upgrade_test")
            assert connection.exec_driver_sql(
                "select version_num from alembic_version"
            ).scalar_one() == "20261217_0037"

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        self.token = uuid4().hex
        self.expediente = f"FC03B05-{self.token[:24]}"
        self.usuario = str(uuid4())
        self.proveedor = str(uuid4())
        self.cuit = f"30{int(self.token[:9], 16) % 1000000000:09d}"
        self.configuracion = f"FC03B05-{self.token[:24]}"
        self.contrataciones = []
        self.documentos = []
        self.disposiciones = []
        self.ahora = datetime(2026, 12, 3, 15, 0)
        self.connection = self.engine.connect()
        self.transaction = self.connection.begin()
        self.factory = sessionmaker(
            bind=self.connection,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        )
        self.old_finalizacion = api_expedientes.finalizacion_expediente_service
        self.old_archivo = api_expedientes.registro_archivo_service
        self.old_firma = api_expedientes.registro_firma_service
        self.role = RolUsuario.SECRETARIO_TECNICO
        self.client = TestClient(app)

        def authorize(_request: Request):
            actor = SimpleNamespace(
                id=self.usuario,
                nombre="Secretaría Técnica de prueba FC03-B-I05",
                rol="SECRETARIO_TECNICO",
            )
            establecer_actor(actor)
            return actor

        app.dependency_overrides.pop(autorizar_operacion, None)
        app.dependency_overrides[autorizar_operacion] = authorize
        app.dependency_overrides[usuario_actual] = lambda: UsuarioRead(
            id=self.usuario,
            nombre="Secretaría Técnica de prueba FC03-B-I05",
            email=f"{self.usuario}@example.invalid",
            rol=self.role,
            activo=True,
            creado_en=self.ahora,
        )
        api_expedientes.finalizacion_expediente_service = FinalizacionExpedienteService(
            PostgresFinalizacionExpedientePersistence(self.factory),
            now=lambda: self.ahora,
        )
        api_expedientes.registro_archivo_service = RegistroArchivoService(
            PostgresRegistrarArchivoPersistence(self.factory),
            today=lambda: self.ahora.date(),
        )
        api_expedientes.registro_firma_service = RegistroFirmaService(
            PostgresRegistrarFirmaPersistence(self.factory),
            today=lambda: self.ahora.date(),
        )
        self.client.__enter__()
        historial_service.configurar_persistencia(
            PostgresHistorialExpedienteRepository(self.factory)
        )
        self.connection.execute(text("""
            insert into usuarios
                (id,nombre,email,rol,password_hash,activo,creado_en,actualizado_en)
            values (:id,'Secretaría Técnica de prueba FC03-B-I05',:email,
                    'SECRETARIO_TECNICO','hash-ficticio',true,:ahora,:ahora)
        """), {"id": self.usuario, "email": f"{self.usuario}@example.invalid", "ahora": self.ahora})
        self.connection.execute(text("""
            insert into proveedores (id_proveedor,cuit,razon_social,activo)
            values (:id,:cuit,'Proveedor Ficticio FC03-B-I05',true)
        """), {"id": self.proveedor, "cuit": self.cuit})
        self.connection.execute(text("""
            insert into configuraciones_uc
                (id_configuracion,fecha_inicio_vigencia,fecha_fin_vigencia,
                 valor_uc,moneda,resolucion,organismo_emisor,estado)
            values (:id,'2026-01-01',null,1,'ARS','Resolución ficticia FC03-B-I05',
                    'Prueba aislada','VIGENTE')
        """), {"id": self.configuracion})

    def tearDown(self):
        self.client.__exit__(None, None, None)
        app.dependency_overrides.pop(autorizar_operacion, None)
        app.dependency_overrides.pop(requerir_responsable_contractual, None)
        app.dependency_overrides.pop(usuario_actual, None)
        api_expedientes.finalizacion_expediente_service = self.old_finalizacion
        api_expedientes.registro_archivo_service = self.old_archivo
        api_expedientes.registro_firma_service = self.old_firma
        historial_service.configurar_persistencia(None)
        self.transaction.rollback()
        self.connection.close()

    def crear_caso(self, importes_contrato, importes_op, formalizada=True, cerrado=False):
        connection = self.connection
        estado = "CERRADO" if cerrado else "VALIDADO"
        connection.execute(text("""
            insert into expedientes
                (id,numero_interno,tipo_tramite,estado,establecimiento,objeto,
                 creado,configuracion_uc_id,fecha_cierre,usuario_registro_cierre,
                 registrado_cierre_en)
            values (:id,:numero,'FONDO_COMPENSADOR',:estado,'EP Ficticia',
                    'Fixture FC03-B-I05',:creado,:config,:fecha_cierre,
                    :usuario_cierre,:registrado_cierre)
        """), {
            "id": self.expediente, "numero": self.expediente,
            "estado": estado, "creado": self.ahora,
            "config": self.configuracion,
            "fecha_cierre": date(2026, 12, 3) if cerrado else None,
            "usuario_cierre": "Prueba previa" if cerrado else None,
            "registrado_cierre": self.ahora if cerrado else None,
        })
        for index, importe in enumerate(importes_contrato):
            contract_id = str(uuid4())
            self.contrataciones.append(contract_id)
            connection.execute(text("""
                insert into contrataciones
                    (id,expediente_id,proveedor_id,proveedor_cuit,objeto,
                     importe_original,importe_vigente,fecha,estado,
                     usuario_responsable,creada_en)
                values (:id,:exp,:prov,:cuit,:objeto,:importe,:importe,
                        '2026-12-03','VIGENTE',:usuario,:creada)
            """), {
                "id": contract_id, "exp": self.expediente,
                "prov": self.proveedor, "cuit": self.cuit,
                "objeto": f"Objeto ficticio {index + 1}",
                "importe": importe, "usuario": self.usuario, "creada": self.ahora,
            })
        for index, importe in enumerate(importes_op):
            contract_id = (
                self.contrataciones[min(index, len(self.contrataciones) - 1)]
                if self.contrataciones else None
            )
            numero = f"FC03B05-{self.token[:10]}-{index + 1}"
            sequence = connection.execute(text("""
                insert into documentos
                    (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,
                     contratacion_id,importe_bruto_op,cuit_op,numero_op,estado_op)
                values (:exp,'OP','OP ficticia FC03-B-I05.pdf','ficticio/op.pdf',
                        :fecha,:contrato,:importe,:cuit,:numero,'VIGENTE')
                returning secuencia
            """), {
                "exp": self.expediente, "fecha": self.ahora,
                "contrato": contract_id,
                "importe": importe, "cuit": self.cuit, "numero": numero,
            }).scalar_one()
            self.documentos.append(sequence)
            disposition_id = str(uuid4())
            self.disposiciones.append(disposition_id)
            connection.execute(text("""
                insert into disposiciones
                    (id_disposicion,expediente_id,configuracion_uc_id,
                     numero_disposicion,fecha_emision,fondo_interviniente,
                     numero_op,proveedor,cuit,importe,objeto,establecimiento,
                     valor_uc_aplicado,cantidad_uc,procedimiento_contratacion,
                     norma_uc,texto_emitido,ruta_docx,documento_op_secuencia,
                     contratacion_id,fecha_formalizacion,
                     usuario_registro_formalizacion,registrado_formalizacion_en)
                values (:id,:exp,:config,:numero_dispo,:fecha,'FONDO_COMPENSADOR',
                        :numero_op,'Proveedor Ficticio FC03-B-I05',:cuit,
                        :importe,'Objeto ficticio','EP Ficticia',1,:importe,
                        'Procedimiento ficticio','Normativa de prueba','Texto ficticio',
                        'ficticio/disposicion.docx',:documento,:contrato,:formalizada,
                        :usuario,:registrada)
            """), {
                "id": disposition_id, "exp": self.expediente,
                "config": self.configuracion,
                "numero_dispo": f"FC03B05/{self.token[:10]}/{index + 1}",
                "fecha": self.ahora, "numero_op": numero, "cuit": self.cuit,
                "importe": importe, "documento": sequence,
                "contrato": contract_id,
                "formalizada": date(2026, 12, 3) if formalizada else None,
                "usuario": "Secretaría Técnica de prueba FC03-B-I05" if formalizada else None,
                "registrada": self.ahora if formalizada else None,
            })

    def test_maestro_no_altera_el_nombre_historico_y_bloquea_nuevas_contrataciones(self):
        from sqlalchemy.exc import DBAPIError

        from app.infrastructure.database.repositories.proveedor_postgres_repository import PostgresProveedorRepository
        from app.schemas.contratacion import ContratacionCreate
        from app.services.contrataciones import ContratacionConflictoError, ContratacionesService

        self.crear_caso([], [])
        contrato_service = ContratacionesService(self.factory)
        maestro = PostgresProveedorRepository(self.factory)
        actor = self.client.app.dependency_overrides[usuario_actual]()
        solicitud = ContratacionCreate(proveedor_id=self.proveedor, objeto="Prueba institucional",
                                        importe_contratado=100, fecha=self.ahora.date())
        creado = contrato_service.crear(self.expediente, solicitud, actor)
        maestro.modificar_razon_social(self.proveedor, "Nombre posterior", "Rectificación", actor)
        maestro.actualizar_estado(self.proveedor, False, "Baja de prueba", actor)
        [recuperado] = contrato_service.listar(self.expediente)
        proveedor_op = contrato_service.proveedor_contratacion_op(self.expediente, creado.id)
        self.assertEqual(recuperado.proveedor_razon_social, creado.proveedor_razon_social)
        self.assertEqual(proveedor_op.proveedor_razon_social, creado.proveedor_razon_social)
        self.assertEqual(proveedor_op.proveedor_cuit, self.cuit)
        self.assertFalse(proveedor_op.proveedor_activo)
        with self.assertRaises(ContratacionConflictoError):
            contrato_service.crear(self.expediente, solicitud, actor)
        with self.assertRaises(DBAPIError), self.connection.begin_nested():
            self.connection.execute(text("UPDATE proveedores SET cuit='30000000007' WHERE id_proveedor=:id"),
                                    {"id": self.proveedor})
        with self.assertRaises(DBAPIError), self.connection.begin_nested():
            self.connection.execute(text("DELETE FROM historial_proveedores WHERE proveedor_id=:id"),
                                    {"id": self.proveedor})

    def cerrar(self):
        return self.client.post(
            f"/expedientes/{self.expediente}/cierre",
            json={"fecha_cierre": "2026-12-03", "confirmacion_completitud": True},
        )

    def test_borrador_durable_version_historial_y_obsolescencia(self):
        from unittest.mock import patch
        from app.core.actor_context import iniciar_contexto_actor, finalizar_contexto_actor
        from app.domain.habilitacion_proveedor_op import EstadoHabilitacionProveedorOP
        from app.infrastructure.database.repositories.borrador_disposicion_postgres import PostgresBorradorDisposicionRepository
        from app.repositories.borrador_disposicion_repository import ConflictoBorradorDisposicionError
        from app.schemas.disposicion import DisposicionRead, DisposicionUpdate
        from app.services.disposiciones import BorradorDisposicionObsoletoError, DisposicionService

        self.crear_caso([], [])
        secuencia = self.connection.execute(text("""
            insert into documentos (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,estado_op)
            values (:id,'OP','OP ficticia E5.pdf','ficticio/op-e5.pdf',:fecha,'VIGENTE')
            returning secuencia
        """), {"id": self.expediente, "fecha": self.ahora}).scalar_one()
        documento = f"DOC-{secuencia:06d}"
        repositorio = PostgresBorradorDisposicionRepository(self.factory)
        servicio = DisposicionService(repositorio)
        lector = DisposicionService(PostgresBorradorDisposicionRepository(self.factory))
        origen = DisposicionRead(
            expediente_id=self.expediente, documento_op_id=documento, numero_disposicion=None,
            estado="BORRADOR_PLANTILLA", visto="Visto de origen", considerando="Considerando",
            dispone="Dispone", observaciones_ia=[], creado=self.ahora, actualizado=self.ahora,
            huella_origen="a" * 64,
        )
        habilitacion = SimpleNamespace(
            estado=EstadoHabilitacionProveedorOP.HABILITADO, control_proveedor_op_id=None,
            seleccion_proveedor_id=None, proveedor_definitivo_id=None,
            proveedor_definitivo_cuit=None, proveedor_definitivo_razon_social=None,
        )
        token = iniciar_contexto_actor()
        self.addCleanup(finalizar_contexto_actor, token)
        establecer_actor(SimpleNamespace(id=self.usuario, nombre="Secretaría de prueba E5"))
        with patch("app.services.disposiciones.expediente_service.obtener",
                   return_value=SimpleNamespace(estado="VALIDADO")), patch(
            "app.services.disposiciones.evaluar_habilitacion_proveedor_op_service.evaluar",
            return_value=habilitacion,
        ), patch.object(DisposicionService, "_preparar_borrador", side_effect=lambda *_: origen.model_copy()):
            inicial = servicio.generar_borrador(self.expediente, documento)
            self.assertEqual(inicial.version, 1)
            self.assertEqual(inicial.creado_por, self.usuario)
            self.assertEqual(lector.generar_borrador(self.expediente, documento).id_borrador, inicial.id_borrador)
            guardado = lector.actualizar_borrador(
                self.expediente, documento,
                DisposicionUpdate(version=1, visto="Texto manual", numero_disposicion="15/2026"),
            )
            self.assertEqual((guardado.version, guardado.visto, guardado.numero_disposicion), (2, "Texto manual", "15/2026"))
            self.assertTrue(guardado.modificado_manualmente)
            self.assertEqual(guardado.actualizado_por, self.usuario)
            with self.assertRaises(ConflictoBorradorDisposicionError):
                servicio.actualizar_borrador(self.expediente, documento, DisposicionUpdate(version=1, visto="Edición concurrente"))
            with self.assertRaises(ConflictoBorradorDisposicionError):
                repositorio.guardar(guardado, version=1, accion="BORRADOR_DISPOSICION_ACTUALIZADO")
            with self.assertRaises(ConflictoBorradorDisposicionError):
                servicio.generar_borrador(self.expediente, documento, regenerar=True, version=2)
            origen.huella_origen = "b" * 64
            self.assertTrue(lector.consultar_borrador(self.expediente, documento).obsoleto)
            with self.assertRaises(BorradorDisposicionObsoletoError):
                servicio.obtener_exportable(self.expediente, documento)
            nuevo = servicio.generar_borrador(
                self.expediente, documento, regenerar=True, version=2, confirmar_reemplazo=True,
            )
            self.assertEqual((nuevo.id_borrador, nuevo.version, nuevo.visto), (inicial.id_borrador, 3, "Visto de origen"))
            self.assertFalse(nuevo.modificado_manualmente)
            self.assertEqual(nuevo.numero_disposicion, "15/2026")
            self.assertFalse(lector.consultar_borrador(self.expediente, documento).obsoleto)

        acciones = self.connection.execute(text("""
            select accion from historial_expedientes
            where expediente_id=:id and entidad_id=:borrador
            order by detalle
        """), {"id": self.expediente, "borrador": inicial.id_borrador}).scalars().all()
        self.assertEqual(acciones, [
            "BORRADOR_DISPOSICION_GENERADO", "BORRADOR_DISPOSICION_ACTUALIZADO",
            "BORRADOR_DISPOSICION_REGENERADO",
        ])

    def test_emision_rechaza_saldo_negativo_sin_cambios_ni_word(self):
        from unittest.mock import Mock
        from app.repositories.emitir_disposicion_persistence import ExcesoContractualAlEmitirError

        acto, repo, documento = self._preparar_emision(105)
        historial = text("select count(*) from historial_expedientes where expediente_id=:id")
        antes = self.connection.execute(historial, {"id": self.expediente}).scalar_one()
        generar_word = Mock()
        emision = PostgresEmitirDisposicionPersistence(self.factory)
        with self.assertRaises(ExcesoContractualAlEmitirError) as rechazo:
            emision.emitir(acto, self.expediente, version_borrador=1, preparar_documento=generar_word)
        self.assertEqual(rechazo.exception.exceso, 5)
        self.assertEqual(rechazo.exception.acumulado, 105)
        self.assertEqual(rechazo.exception.contratado, 100)
        generar_word.assert_not_called()
        self.assertEqual(repo.obtener(self.expediente, documento).version, 1)
        self.assertEqual(repo.obtener(self.expediente, documento).estado, "BORRADOR_PLANTILLA")
        self.assertEqual(self.connection.execute(historial, {"id": self.expediente}).scalar_one(), antes)
        self.assertEqual(self.connection.execute(text(
            "select count(*) from disposiciones where expediente_id=:id"
        ), {"id": self.expediente}).scalar_one(), 0)

    def _incorporar_op_sintetica(self, contrato, monto, estado):
        self.connection.execute(text("""
            insert into documentos (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,
                                    estado_op,contratacion_id,importe_bruto_op,cuit_op,numero_op)
            values (:id,'OP','OP sintética','ficticio/op-extra.pdf',:fecha,
                    :estado,:contrato,:monto,:cuit,:numero)
        """), {"id": self.expediente, "fecha": self.ahora, "contrato": contrato,
               "monto": monto, "estado": estado, "cuit": self.cuit, "numero": f"EXTRA-{self.token}"})

    def test_emision_admite_pago_parcial_y_excluye_op_invalidada(self):
        acto, _, _ = self._preparar_emision(40)
        self._incorporar_op_sintetica(self.contrataciones[0], 90, "INVALIDADA")
        guardada = PostgresEmitirDisposicionPersistence(self.factory).emitir(
            acto, self.expediente, version_borrador=1,
        )
        self.assertEqual(guardada.importe, 40)

    def test_emision_no_compensa_exceso_entre_contrataciones(self):
        from app.repositories.emitir_disposicion_persistence import ExcesoContractualAlEmitirError

        acto, _, _ = self._preparar_emision(40, (100, 100))
        self._incorporar_op_sintetica(self.contrataciones[1], 105, "VIGENTE")
        with self.assertRaises(ExcesoContractualAlEmitirError) as rechazo:
            PostgresEmitirDisposicionPersistence(self.factory).emitir(
                acto, self.expediente, version_borrador=1,
            )
        self.assertEqual(rechazo.exception.contratacion_id, self.contrataciones[1])

    def test_emision_espera_modificacion_contractual_concurrente(self):
        from queue import Queue
        from time import monotonic, sleep
        from app.schemas.contratacion import ModificacionContractualCreate
        from app.services.contrataciones import ContratacionesService

        acto, _, _ = self._preparar_emision(40, guardar_borrador=False)
        self.transaction.commit()
        self.transaction = self.connection.begin()
        pids = Queue()

        def emitir():
            with self.engine.connect() as otra, otra.begin() as transaccion:
                pids.put(otra.exec_driver_sql("select pg_backend_pid()").scalar_one())
                fabrica = sessionmaker(bind=otra, join_transaction_mode="create_savepoint")
                resultado = PostgresEmitirDisposicionPersistence(fabrica).emitir(acto, self.expediente)
                transaccion.rollback()
                return resultado

        try:
            actor = app.dependency_overrides[usuario_actual]()
            ContratacionesService(self.factory).modificar(
                self.contrataciones[0], ModificacionContractualCreate(importe_nuevo=60, motivo="Prueba"),
                actor,
            )
            with ThreadPoolExecutor(max_workers=1) as pool:
                futuro = pool.submit(emitir)
                try:
                    pid = pids.get(timeout=5)
                    limite = monotonic() + 5
                    bloqueada = False
                    while monotonic() < limite and not futuro.done():
                        bloqueada = self.connection.execute(
                            text("select pg_backend_pid() = any(pg_blocking_pids(:pid))"), {"pid": pid},
                        ).scalar_one()
                        if bloqueada:
                            break
                        sleep(0.02)
                    self.assertTrue(bloqueada, "La emisión debe esperar el bloqueo económico del expediente.")
                finally:
                    self.transaction.rollback()
                self.assertEqual(futuro.result(timeout=5).importe, 40)
        finally:
            if self.transaction.is_active:
                self.transaction.rollback()
            with self.connection.begin():
                for tabla in ("controles_proveedor_op", "documentos", "contrataciones"):
                    self.connection.execute(text(f"delete from {tabla} where expediente_id=:id"), {"id": self.expediente})
                self.connection.execute(text("delete from expedientes where id=:id"), {"id": self.expediente})
                self.connection.execute(text("delete from configuraciones_uc where id_configuracion=:id"), {"id": self.configuracion})
                self.connection.execute(text("delete from proveedores where id_proveedor=:id"), {"id": self.proveedor})
                self.connection.execute(text("delete from usuarios where id=:id"), {"id": self.usuario})
            self.transaction = self.connection.begin()

    def _preparar_emision(self, importe=100, contratos=(100,), *, guardar_borrador=True):
        from decimal import Decimal
        from app.core.actor_context import iniciar_contexto_actor, finalizar_contexto_actor
        from app.domain.disposicion import Disposicion
        from app.infrastructure.database.repositories.borrador_disposicion_postgres import PostgresBorradorDisposicionRepository
        from app.schemas.disposicion import DisposicionRead

        self.crear_caso(contratos, [])
        contrato = self.contrataciones[0]
        numero_op = f"2026-{int(self.token[:12], 16)}"
        secuencia = self.connection.execute(text("""
            insert into documentos (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,
                                    estado_op,contratacion_id,importe_bruto_op,cuit_op,numero_op,
                                    liquidacion_distrito,liquidacion_fondo,liquidacion_original)
            values (:id,'OP','OP ficticia E5.pdf','ficticio/op-e5.pdf',:fecha,
                    'VIGENTE',:contrato,:importe,:cuit,:numero,'033','FONDO_COMPENSADOR',:numero)
            returning secuencia
        """), {"id": self.expediente, "fecha": self.ahora, "contrato": contrato,
               "cuit": self.cuit, "numero": numero_op, "importe": importe}).scalar_one()
        control = str(uuid4())
        self.connection.execute(text("""
            insert into controles_proveedor_op
                (id_control,secuencia,expediente_id,documento_secuencia,contratacion_id,
                 estado,proveedor_cuit_seleccionado,proveedor_razon_social_seleccionada,
                 cuit_detectado,advertencias,fecha_control,modo_analisis)
            values (:control,nextval('controles_proveedor_op_secuencia_seq'),:id,:doc,:contrato,
                    'COINCIDE',:cuit,'Proveedor ficticio',:cuit,'[]',:fecha,'PDF')
        """), {"control": control, "id": self.expediente, "doc": secuencia,
               "contrato": contrato, "cuit": self.cuit, "fecha": self.ahora})
        documento = f"DOC-{secuencia:06d}"
        borrador = DisposicionRead(
            expediente_id=self.expediente, documento_op_id=documento, numero_disposicion=None,
            estado="BORRADOR_PLANTILLA", visto="Visto", considerando="Considerando",
            dispone="Dispone", observaciones_ia=[], creado=self.ahora, actualizado=self.ahora,
            huella_origen="a" * 64,
        )
        token = iniciar_contexto_actor()
        self.addCleanup(finalizar_contexto_actor, token)
        establecer_actor(SimpleNamespace(id=self.usuario, nombre="Secretaría de prueba E5"))
        repo = PostgresBorradorDisposicionRepository(self.factory)
        if guardar_borrador:
            repo.guardar(borrador, version=None, accion="BORRADOR_DISPOSICION_GENERADO")
        acto = Disposicion(
            id_disposicion=str(uuid4()), expediente_id=self.expediente,
            configuracion_uc_id=self.configuracion, numero_disposicion=f"E5/{self.token[:10]}",
            fecha_emision=self.ahora, fondo_interviniente="FONDO_COMPENSADOR",
            numero_op=numero_op, numero_liquidacion=numero_op, proveedor="Proveedor ficticio",
            cuit=self.cuit, importe=Decimal(importe), objeto="Objeto", establecimiento="EP",
            valor_uc_aplicado=Decimal(1), cantidad_uc=Decimal(100),
            procedimiento_contratacion="Factura conformada", norma_uc="Norma ficticia",
            texto_emitido="Texto confirmado", ruta_docx="exports/prueba-e5.docx",
            documento_op_id=documento, control_proveedor_op_id=control, contratacion_id=contrato,
            proveedor_definitivo_id=self.proveedor, proveedor_definitivo_cuit=self.cuit,
        )
        return acto, repo, documento

    def test_emision_bloquea_version_y_revierte_estado_con_el_acto(self):
        from app.repositories.emitir_disposicion_persistence import ContextoEmisionObsoletoError

        acto, repo, documento = self._preparar_emision()
        emision = PostgresEmitirDisposicionPersistence(self.factory)
        with self.assertRaises(ContextoEmisionObsoletoError):
            emision.emitir(acto, self.expediente, version_borrador=2)
        self.assertEqual(repo.obtener(self.expediente, documento).version, 1)
        respaldo = self.connection.begin_nested()
        emision.emitir(acto, self.expediente, version_borrador=1)
        self.assertEqual(repo.obtener(self.expediente, documento).estado, "EMITIDO")
        respaldo.rollback()
        self.assertEqual(repo.obtener(self.expediente, documento).estado, "BORRADOR_PLANTILLA")
        self.assertEqual(self.connection.execute(text(
            "select count(*) from disposiciones where expediente_id=:id"
        ), {"id": self.expediente}).scalar_one(), 0)
        self.assertEqual(self.connection.execute(text("""
            select count(*) from historial_expedientes
            where expediente_id=:id and accion='DISPOSICION_GENERADA'
        """), {"id": self.expediente}).scalar_one(), 0)

    def test_borrador_no_reemplaza_disposicion_historica_ni_actua_en_cerrado(self):
        from app.core.actor_context import iniciar_contexto_actor, finalizar_contexto_actor
        from app.domain.finalizacion_expediente import ExpedienteTerminalError
        from app.infrastructure.database.repositories.borrador_disposicion_postgres import PostgresBorradorDisposicionRepository
        from app.repositories.borrador_disposicion_repository import ConflictoBorradorDisposicionError
        from app.schemas.disposicion import DisposicionRead

        self.crear_caso([100], [100])
        def leer_acto():
            return self.connection.execute(text("""
                select texto_emitido,ruta_docx,fecha_formalizacion
                from disposiciones where expediente_id=:id
            """), {"id": self.expediente}).one()

        original = leer_acto()
        documento = f"DOC-{self.documentos[0]:06d}"
        borrador = DisposicionRead(
            expediente_id=self.expediente, documento_op_id=documento,
            numero_disposicion=None, estado="BORRADOR_PLANTILLA", visto="Visto",
            considerando="Considerando", dispone="Dispone", observaciones_ia=[],
            creado=self.ahora, actualizado=self.ahora, huella_origen="a" * 64,
        )
        repo = PostgresBorradorDisposicionRepository(self.factory)
        token = iniciar_contexto_actor()
        self.addCleanup(finalizar_contexto_actor, token)
        with self.assertRaisesRegex(ConflictoBorradorDisposicionError, "usuario autenticado"):
            repo.guardar(borrador, version=None, accion="BORRADOR_DISPOSICION_GENERADO")
        establecer_actor(SimpleNamespace(id=self.usuario, nombre="Secretaría de prueba E5"))
        with self.assertRaisesRegex(ConflictoBorradorDisposicionError, "ya tiene una disposición"):
            repo.guardar(borrador, version=None, accion="BORRADOR_DISPOSICION_GENERADO")
        self.connection.execute(text("""
            update expedientes
            set estado='CERRADO', fecha_cierre=:fecha,
                usuario_registro_cierre='Secretaría de prueba E5', registrado_cierre_en=:ahora
            where id=:id
        """), {"id": self.expediente, "fecha": self.ahora.date(), "ahora": self.ahora})
        with self.assertRaises(ExpedienteTerminalError):
            repo.guardar(borrador, version=None, accion="BORRADOR_DISPOSICION_GENERADO")
        self.assertIsNone(repo.obtener(self.expediente, documento))
        self.assertEqual(leer_acto(), original)

    def reabrir(self, motivo="Corrección ficticia de prueba", confirmacion=True):
        return self.client.post(
            f"/expedientes/{self.expediente}/reapertura",
            json={"motivo": motivo, "confirmacion_reapertura": confirmacion},
        )

    def agregar_evento_cierre_anterior(self):
        self.connection.execute(text("""
            insert into historial_expedientes
                (id, expediente_id, accion, usuario, usuario_id, registrado_en,
                 fecha_administrativa, entidad_tipo, entidad_id, motivo, detalle)
            values (:id,:exp,'EXPEDIENTE_CERRADO','Secretaría previa',:usuario,
                    :registrado,'2026-12-03','EXPEDIENTE',:exp,null,'cierre previo')
        """), {"id": str(uuid4()), "exp": self.expediente,
               "usuario": self.usuario, "registrado": self.ahora})

    def estado_y_eventos(self):
        state = self.connection.execute(text(
            "select estado from expedientes where id=:id"
        ), {"id": self.expediente}).scalar_one()
        events = self.connection.execute(text("""
            select count(*) filter (where accion='EXPEDIENTE_CERRADO'),
                   count(*) filter (where accion='EXPEDIENTE_ARCHIVADO')
            from historial_expedientes where expediente_id=:id
        """), {"id": self.expediente}).one()
        return state, events

    def test_http_rechaza_cierre_parcial_y_no_registra_evento(self):
        self.crear_caso([3000000], [900000])
        habilitacion = self.client.get(
            f"/expedientes/{self.expediente}/habilitacion-cierre"
        )
        self.assertEqual(habilitacion.status_code, 200, habilitacion.text)
        payload = habilitacion.json()
        self.assertFalse(payload["habilitado"])
        self.assertEqual(payload["estado"], "SALDO_CONTRACTUAL_PENDIENTE")
        self.assertIn("siguientes Liquidaciones de Pago", payload["proxima_accion"])
        self.assertEqual(len(payload["contrataciones_pendientes"]), 1)
        self.assertEqual(
            Decimal(payload["contrataciones_pendientes"][0]["saldo_pendiente"]),
            Decimal("2100000.00"),
        )
        response = self.cerrar()
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (0, 0)))

    def test_http_rechaza_cierre_con_varios_contratos_si_uno_tiene_saldo(self):
        self.crear_caso([900000, 2100000], [900000])
        response = self.cerrar()
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (0, 0)))

    def test_http_rechaza_cierre_si_no_hay_contrato_que_sustente_la_economia(self):
        self.crear_caso([], [900000])
        response = self.cerrar()
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (0, 0)))

    def test_http_rechaza_total_ejecutado_con_disposicion_no_formalizada(self):
        self.crear_caso([900000], [900000], formalizada=False)
        response = self.cerrar()
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (0, 0)))

    def test_endpoints_legacy_no_cierran_ni_archivan_expediente_validado(self):
        self.crear_caso([900000], [900000])
        firma = self.client.post(
            f"/expedientes/{self.expediente}/registrar-firma",
            json={"fecha_firma": "2026-12-03"},
        )
        archivo = self.client.post(
            f"/expedientes/{self.expediente}/registrar-archivo",
            json={"fecha_archivo": "2026-12-03"},
        )
        self.assertEqual(firma.status_code, 409, firma.text)
        self.assertEqual(archivo.status_code, 409, archivo.text)
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (0, 0)))

    def test_archivo_rechaza_cierre_irregular_en_endpoints_actual_y_legacy(self):
        self.crear_caso([3000000], [900000], cerrado=True)
        # The initial state is intentionally raw fixture data; only the reject
        # response should occur, so no closure audit event exists yet.
        for route in ("archivo", "registrar-archivo"):
            with self.subTest(route=route):
                response = self.client.post(
                    f"/expedientes/{self.expediente}/{route}",
                    json={"fecha_archivo": "2026-12-03"},
                )
                self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.estado_y_eventos(), ("CERRADO", (0, 0)))

    def test_cierre_permitido_si_contratos_completos_y_disposiciones_formalizadas(self):
        self.crear_caso([300000, 600000], [300000, 600000])
        response = self.cerrar()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.estado_y_eventos(), ("CERRADO", (1, 0)))
        event = self.connection.execute(text("""
            select usuario_id, usuario from historial_expedientes
            where expediente_id=:id and accion='EXPEDIENTE_CERRADO'
        """), {"id": self.expediente}).one()
        self.assertEqual(event, (self.usuario, "Secretaría Técnica de prueba FC03-B-I05"))

    def test_reapertura_requiere_motivo_y_confirmacion_explicita(self):
        self.crear_caso([3000000], [900000], cerrado=True)
        self.agregar_evento_cierre_anterior()
        response = self.client.post(
            f"/expedientes/{self.expediente}/reapertura",
            json={"motivo": "   ", "confirmacion_reapertura": True},
        )
        self.assertEqual(response.status_code, 422, response.text)
        response = self.client.post(
            f"/expedientes/{self.expediente}/reapertura",
            json={"motivo": "Motivo de prueba", "confirmacion_reapertura": False},
        )
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(self.estado_y_eventos(), ("CERRADO", (1, 0)))

    def test_reapertura_solo_roles_autorizados(self):
        self.crear_caso([3000000], [900000], cerrado=True)
        self.agregar_evento_cierre_anterior()
        self.role = RolUsuario.OPERADOR
        denied = self.reabrir()
        self.assertEqual(denied.status_code, 403, denied.text)
        self.assertEqual(self.estado_y_eventos(), ("CERRADO", (1, 0)))
        self.role = RolUsuario.ADMINISTRADOR
        allowed = self.reabrir()
        self.assertEqual(allowed.status_code, 200, allowed.text)
        self.assertEqual(allowed.json()["estado"], "PENDIENTE_VALIDACION")
        self.assertEqual(self.estado_y_eventos(), ("PENDIENTE_VALIDACION", (1, 0)))
        self.assertEqual(self.connection.execute(text("""
            select count(*) from historial_expedientes
            where expediente_id=:id and accion='EXPEDIENTE_REABIERTO'
        """), {"id": self.expediente}).scalar_one(), 1)

    def test_reapertura_conserva_documentos_contratacion_disposicion_y_cierre(self):
        self.crear_caso([3000000], [900000], formalizada=True, cerrado=True)
        self.connection.execute(text("""
            insert into validaciones_administrativas
                (expediente_id,resultado,usuario,fecha_validacion,motivo_observacion,
                 estado_expediente)
            values (:id,'VALIDADA','Secretaría previa','2026-12-03',null,'VALIDADO')
        """), {"id": self.expediente})
        self.agregar_evento_cierre_anterior()
        response = self.reabrir("Reapertura motivada ficticia")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["estado"], "VALIDADO")
        self.assertEqual(self.estado_y_eventos(), ("VALIDADO", (1, 0)))
        values = self.connection.execute(text("""
            select e.fecha_cierre, e.usuario_registro_cierre,
                   (select count(*) from contrataciones c where c.expediente_id=e.id),
                   (select count(*) from documentos d where d.expediente_id=e.id),
                   (select count(*) from disposiciones d where d.expediente_id=e.id),
                   (select count(*) from historial_expedientes h where h.expediente_id=e.id
                    and h.accion='EXPEDIENTE_CERRADO'),
                   (select count(*) from historial_expedientes h where h.expediente_id=e.id
                    and h.accion='EXPEDIENTE_REABIERTO' and h.usuario_id=:usuario
                    and h.motivo='Reapertura motivada ficticia'
                    and h.detalle like '%cierre_anterior%')
            from expedientes e where e.id=:id
        """), {"id": self.expediente, "usuario": self.usuario}).one()
        self.assertEqual(values, (None, None, 1, 1, 1, 1, 1))

    def test_reapertura_rechaza_archivado_y_duplicado(self):
        self.crear_caso([3000000], [900000], cerrado=True)
        self.agregar_evento_cierre_anterior()
        self.connection.execute(text("""
            update expedientes set estado='ARCHIVADO', fecha_archivo='2026-12-03',
                usuario_registro_archivo='Archivo ficticio'
            where id=:id
        """), {"id": self.expediente})
        archived = self.reabrir()
        self.assertEqual(archived.status_code, 409, archived.text)
        self.connection.execute(text("""
            update expedientes set estado='CERRADO', fecha_archivo=null,
                usuario_registro_archivo=null where id=:id
        """), {"id": self.expediente})
        first = self.reabrir()
        second = self.reabrir()
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(second.status_code, 409, second.text)
        self.assertEqual(self.connection.execute(text("""
            select count(*) from historial_expedientes
            where expediente_id=:id and accion='EXPEDIENTE_REABIERTO'
        """), {"id": self.expediente}).scalar_one(), 1)

    def test_numero_equivalente_reserva_global_y_conserva_el_original(self):
        from app.infrastructure.database.persistence.disposicion_conflicts import verificar_disposicion_duplicada
        from app.repositories.disposicion_repository import DisposicionYaRegistradaError

        self.crear_caso([900000], [900000])
        numero = f"FC03-D-{self.token[:10]}/2026"
        historico = numero.replace("/", " / ") + ". "
        self.connection.execute(text(
            "update disposiciones set numero_disposicion=:numero where id_disposicion=:id"
        ), {"numero": historico, "id": self.disposiciones[0]})
        propuesta = SimpleNamespace(id_disposicion=str(uuid4()), numero_disposicion=numero, documento_op_id=None)
        with self.factory() as session:
            with self.assertRaises(DisposicionYaRegistradaError):
                verificar_disposicion_duplicada(session, propuesta)
            with self.engine.connect() as concurrente:
                self.assertFalse(concurrente.scalar(text("select pg_try_advisory_xact_lock(47303, 2)")))
        self.assertEqual(self.connection.scalar(text(
            "select numero_disposicion from disposiciones where id_disposicion=:id"
        ), {"id": self.disposiciones[0]}), historico)

    def test_analisis_http_terminal_no_modifica_documento_ni_historial(self):
        from unittest.mock import patch
        from app.infrastructure.database.repositories.expediente_postgres_repository import PostgresExpedienteRepository

        self.crear_caso([900000], [900000], cerrado=True)
        repo = PostgresExpedienteRepository(self.factory)
        documento = f"DOC-{self.documentos[0]:06d}"

        def snapshot():
            return self.connection.execute(text("""
                select to_jsonb(d)::text, e.configuracion_uc_id,
                       (select count(*) from historial_expedientes h where h.expediente_id=e.id)
                from expedientes e join documentos d on d.expediente_id=e.id where e.id=:id
            """), {"id": self.expediente}).one()

        with patch.object(api_expedientes, "obtener_expediente", side_effect=repo.obtener_por_id):
            for estado in ("CERRADO", "ARCHIVADO"):
                if estado == "ARCHIVADO":
                    self.connection.execute(text("""
                        update expedientes set estado='ARCHIVADO', fecha_archivo='2026-12-03',
                            usuario_registro_archivo='Archivo ficticio' where id=:id
                    """), {"id": self.expediente})
                antes = snapshot()
                for ruta in (
                    f"/expedientes/{self.expediente}/analizar-op",
                    f"/expedientes/{self.expediente}/documentos/{documento}/analisis-op",
                    f"/expedientes/{self.expediente}/validar",
                ):
                    response = self.client.post(ruta)
                    self.assertEqual(response.status_code, 409, response.text)
                    self.assertEqual(snapshot(), antes)

    def test_concurrencia_dos_solicitudes_solo_reabre_una_vez(self):
        # Fixture committed in the isolated upgrade DB so each worker obtains an
        # independent PostgreSQL connection and exercises SELECT FOR UPDATE.
        token = uuid4().hex
        expediente_id = f"FC03B05RACE-{token[:20]}"
        usuario_id = str(uuid4())
        ahora = self.ahora
        with self.engine.begin() as connection:
            connection.execute(text("""
                insert into usuarios
                    (id,nombre,email,rol,password_hash,activo,creado_en,actualizado_en)
                values (:id,'Administrador concurrente de prueba',:email,
                        'ADMINISTRADOR','hash-ficticio',true,:ahora,:ahora)
            """), {"id": usuario_id, "email": f"{usuario_id}@example.invalid",
                   "ahora": ahora})
            connection.execute(text("""
                insert into expedientes
                    (id,numero_interno,tipo_tramite,estado,establecimiento,objeto,
                     creado,fecha_cierre,usuario_registro_cierre,registrado_cierre_en)
                values (:id,:id,'FONDO_COMPENSADOR','CERRADO','EP ficticia',
                        'Fixture de concurrencia',:ahora,'2026-12-03',
                        'Prueba previa',:ahora)
            """), {"id": expediente_id, "ahora": ahora})
            connection.execute(text("""
                insert into historial_expedientes
                    (id,expediente_id,accion,usuario,usuario_id,registrado_en,
                     fecha_administrativa,entidad_tipo,entidad_id,detalle)
                values (:event,:id,'EXPEDIENTE_CERRADO','Prueba previa',:usuario,
                        :ahora,'2026-12-03','EXPEDIENTE',:id,'cierre previo')
            """), {"event": str(uuid4()), "id": expediente_id,
                   "usuario": usuario_id, "ahora": ahora})

        barrier = Barrier(2)

        def request_reopen():
            barrier.wait(timeout=10)
            try:
                PostgresFinalizacionExpedientePersistence(
                    sessionmaker(bind=self.engine, expire_on_commit=False)
                ).reabrir(
                    expediente_id, "Prueba concurrente", usuario_id,
                    "Administrador concurrente de prueba", ahora,
                )
                return "ok"
            except FinalizacionExpedienteError:
                return "conflict"

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = sorted(pool.map(lambda _: request_reopen(), range(2)))
        self.assertEqual(outcomes, ["conflict", "ok"])
        with self.engine.connect() as connection:
            self.assertEqual(connection.execute(text(
                "select estado from expedientes where id=:id"
            ), {"id": expediente_id}).scalar_one(), "PENDIENTE_VALIDACION")
            self.assertEqual(connection.execute(text("""
                select count(*) from historial_expedientes
                where expediente_id=:id and accion='EXPEDIENTE_REABIERTO'
            """), {"id": expediente_id}).scalar_one(), 1)


if __name__ == "__main__":
    unittest.main()
