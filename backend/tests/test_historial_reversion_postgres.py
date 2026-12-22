"""Failure-injection checks for transactional administrative history on PostgreSQL."""
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.domain.estados import EstadoExpediente
from app.domain.expediente import NumeroInternoRequeridoError
from app.infrastructure.database.persistence.validar_expediente_postgres import (
    PostgresValidarExpedientePersistence,
)
from app.infrastructure.database.models.control_proveedor_op_model import (
    ControlProveedorOPModel,
)
from app.infrastructure.database.models.contratacion_model import (
    ContratacionModel,
    ModificacionContractualModel,
)
from app.infrastructure.database.models.disposicion_model import DisposicionModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.validacion_administrativa_model import (
    ValidacionAdministrativaModel,
)
from app.infrastructure.database.persistence.historial_transaccional import (
    registrar_hooks_historial_transaccional,
)
from app.infrastructure.database.persistence.formalizacion_disposicion_postgres import (
    PostgresFormalizacionDisposicionPersistence,
)
from app.infrastructure.database.persistence.finalizacion_expediente_postgres import (
    PostgresFinalizacionExpedientePersistence,
)
from app.infrastructure.database.session import crear_motor
from app.infrastructure.database.repositories.expediente_postgres_repository import (
    PostgresExpedienteRepository,
)
from app.core.actor_context import (
    establecer_actor,
    finalizar_contexto_actor,
    iniciar_contexto_actor,
)


HABILITAR = os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1"
FAIL_FUNCTION = "sigdst_fc03_e21b_fallar_historial"
FAIL_TRIGGER = "trg_sigdst_fc03_e21b_fallar_historial"


@unittest.skipUnless(HABILITAR, "requiere habilitación explícita y PostgreSQL aislado")
class HistorialReversionOperacionesPostgresTest(unittest.TestCase):
    def setUp(self):
        url = make_url(os.environ["SIGD_ST_TEST_DATABASE_URL"])
        self.assertEqual(url.database, "sigdst_fc03_upgrade_test")
        self.assertEqual(url.username, "sigdst_fc03_test")
        self.engine = crear_motor(url, escrituras_de_prueba=True)
        with self.engine.connect() as connection:
            self.assertEqual(
                connection.exec_driver_sql(
                    "select current_user, current_database()"
                ).one(),
                ("sigdst_fc03_test", "sigdst_fc03_upgrade_test"),
            )
            self.assertEqual(
                connection.exec_driver_sql(
                    "select version_num from alembic_version"
                ).scalar_one(),
                "20261217_0038",
            )
        self.factory = sessionmaker(bind=self.engine, expire_on_commit=False)
        registrar_hooks_historial_transaccional()

    def tearDown(self):
        self.engine.dispose()

    def _seed(self, con_uc=True):
        token = uuid4().hex
        ids = {
            "expediente": f"E21B-{token[:25]}",
            "proveedor": str(uuid4()),
            "contratacion": str(uuid4()),
            "configuracion": f"E21B-{token[:30]}" if con_uc else None,
            "disposicion": str(uuid4()),
            "usuario": str(uuid4()),
            "cuit": f"30{int(token[:9], 16) % 1000000000:09d}",
        }
        now = datetime(2026, 12, 2, 12, 0)
        with self.engine.begin() as connection:
            connection.execute(text("""
                insert into usuarios
                    (id,nombre,email,rol,password_hash,activo,creado_en,actualizado_en)
                values (:id,'Secretario Técnico de prueba',:email,
                        'SECRETARIO_TECNICO','hash-ficticio',true,:ahora,:ahora)
            """), {
                "id": ids["usuario"], "email": f"{ids['usuario']}@example.invalid",
                "ahora": now,
            })
            connection.execute(text("""
                insert into proveedores (id_proveedor,cuit,razon_social,activo)
                values (:id,:cuit,:razon,true)
            """), {"id": ids["proveedor"], "cuit": ids["cuit"], "razon": "Proveedor Ficticio E21B"})
            if con_uc:
                connection.execute(text("""
                    insert into configuraciones_uc
                        (id_configuracion,fecha_inicio_vigencia,fecha_fin_vigencia,
                         valor_uc,moneda,resolucion,organismo_emisor,estado)
                    values (:id,:inicio,null,1,'ARS','Resolución ficticia E21B',
                            'Prueba aislada','VIGENTE')
                """), {"id": ids["configuracion"], "inicio": date(2026, 1, 1)})
            connection.execute(text("""
                insert into expedientes
                    (id,numero_interno,tipo_tramite,estado,establecimiento,objeto,
                     creado,configuracion_uc_id)
                values (:id,:numero,'FONDO_COMPENSADOR',:estado,'EP Ficticia',
                        'Fixture transaccional E21B',:creado,:config)
            """), {
                "id": ids["expediente"], "numero": ids["expediente"],
                "estado": EstadoExpediente.PENDIENTE_VALIDACION.value,
                "creado": now, "config": ids["configuracion"],
            })
            connection.execute(text("""
                insert into contrataciones
                    (id,expediente_id,proveedor_id,proveedor_cuit,objeto,
                     importe_original,importe_vigente,fecha,estado,
                     usuario_responsable,creada_en)
                values (:id,:exp,:prov,:cuit,'Objeto ficticio',1000,1000,
                        :fecha,'VIGENTE','fixture',:creada)
            """), {
                "id": ids["contratacion"], "exp": ids["expediente"],
                "prov": ids["proveedor"], "cuit": ids["cuit"],
                "fecha": date(2026, 12, 2), "creada": now,
            })
            ids["documento_secuencia"] = connection.execute(text("""
                insert into documentos
                    (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,
                     contratacion_id,importe_bruto_op,cuit_op,numero_op,estado_op)
                values (:exp,'OP','OP ficticia E21B.pdf','ficticio/op.pdf',:fecha,
                        :contratacion,1000,:cuit,:numero,'VIGENTE')
                returning secuencia
            """), {
                "exp": ids["expediente"], "fecha": now,
                "contratacion": ids["contratacion"], "cuit": ids["cuit"],
                "numero": f"E21B-{token[:12]}",
            }).scalar_one()
            ids["documento_emision_secuencia"] = connection.execute(text("""
                insert into documentos
                    (expediente_id,tipo,nombre_archivo,ruta,fecha_carga,
                     contratacion_id,importe_bruto_op,cuit_op,numero_op,estado_op)
                values (:exp,'OP','OP emisión ficticia E21B.pdf',
                        'ficticio/op-emision.pdf',:fecha,:contratacion,50,
                        :cuit,:numero,'VIGENTE') returning secuencia
            """), {
                "exp": ids["expediente"], "fecha": now,
                "contratacion": ids["contratacion"], "cuit": ids["cuit"],
                "numero": f"E21B-EM-{token[:12]}",
            }).scalar_one()
            if con_uc:
                connection.execute(text("""
                    insert into disposiciones
                        (id_disposicion,expediente_id,configuracion_uc_id,
                         numero_disposicion,fecha_emision,fondo_interviniente,
                         numero_op,proveedor,cuit,importe,objeto,establecimiento,
                         valor_uc_aplicado,cantidad_uc,procedimiento_contratacion,
                         norma_uc,texto_emitido,ruta_docx,documento_op_secuencia,
                         contratacion_id)
                    values (:id,:exp,:config,:numero,:fecha,'FONDO_COMPENSADOR',
                            :op,'Proveedor Ficticio E21B',:cuit,1000,'Objeto ficticio',
                            'EP Ficticia',1,1000,'Procedimiento de prueba',
                            'Normativa ficticia','Texto ficticio','ficticio/disposicion.docx',
                            :secuencia,:contratacion)
                """), {
                    "id": ids["disposicion"], "exp": ids["expediente"],
                    "config": ids["configuracion"],
                    "numero": f"E21B-DISP-{token[:12]}", "fecha": now,
                    "op": f"E21B-{token[:12]}", "cuit": ids["cuit"],
                    "secuencia": ids["documento_secuencia"],
                    "contratacion": ids["contratacion"],
                })
        return ids, now

    def _install_failing_history_trigger(self):
        with self.engine.begin() as connection:
            connection.execute(text(f"""
                create function public.{FAIL_FUNCTION}() returns trigger
                language plpgsql as $$
                begin
                    raise exception 'E21B intentional history insert failure';
                end;
                $$
            """))
            connection.execute(text(f"""
                create trigger {FAIL_TRIGGER}
                before insert on public.historial_expedientes
                for each row execute function public.{FAIL_FUNCTION}()
            """))

    def _remove_trigger_and_fixture(self, ids):
        with self.engine.begin() as connection:
            connection.execute(text(
                f"drop trigger if exists {FAIL_TRIGGER} on public.historial_expedientes"
            ))
            connection.execute(text(f"drop function if exists public.{FAIL_FUNCTION}()"))
            connection.execute(text(
                "delete from disposiciones where id_disposicion=:id"
            ), {"id": ids["disposicion"]})
            connection.execute(text(
                "delete from controles_proveedor_op where expediente_id=:id"
            ), {"id": ids["expediente"]})
            connection.execute(text(
                "delete from validaciones_administrativas where expediente_id=:id"
            ), {"id": ids["expediente"]})
            connection.execute(text(
                "delete from documentos where expediente_id=:id"
            ), {"id": ids["expediente"]})
            connection.execute(text(
                "delete from modificaciones_contractuales where contratacion_id=:id"
            ), {"id": ids["contratacion"]})
            connection.execute(text(
                "delete from contrataciones where expediente_id=:id"
            ), {"id": ids["expediente"]})
            connection.execute(text(
                "delete from expedientes where id=:id"
            ), {"id": ids["expediente"]})
            connection.execute(text(
                "delete from configuraciones_uc where id_configuracion=:id"
            ), {"id": ids["configuracion"]})
            connection.execute(text(
                "delete from proveedores where id_proveedor=:id"
            ), {"id": ids["proveedor"]})
            connection.execute(text(
                "delete from usuarios where id=:id"
            ), {"id": ids["usuario"]})

    def _assert_failure_rolls_back(self, case):
        ids, now = self._seed()
        if case == "expediente_reabierto":
            with self.engine.begin() as connection:
                connection.execute(text("""
                    update expedientes set estado='CERRADO', fecha_cierre='2026-12-02',
                        usuario_registro_cierre='fixture', registrado_cierre_en=:ahora
                    where id=:id
                """), {"id": ids["expediente"], "ahora": now})
        self._install_failing_history_trigger()
        try:
            if case == "expediente_reabierto":
                with self.assertRaises(DBAPIError) as raised:
                    PostgresFinalizacionExpedientePersistence(
                        self.factory
                    ).reabrir(
                        ids["expediente"], "Reapertura ficticia", ids["usuario"],
                        "Secretario Técnico de prueba", now,
                    )
                self.assertIn("E21B intentional history insert failure", str(raised.exception))
                with self.engine.connect() as connection:
                    state = connection.execute(text("""
                        select estado, fecha_cierre, usuario_registro_cierre,
                               registrado_cierre_en from expedientes where id=:id
                    """), {"id": ids["expediente"]}).one()
                    self.assertEqual(state, ("CERRADO", date(2026, 12, 2), "fixture", now))
                    self.assertEqual(connection.execute(text("""
                        select count(*) from historial_expedientes
                        where expediente_id=:id and accion='EXPEDIENTE_REABIERTO'
                    """), {"id": ids["expediente"]}).scalar_one(), 0)
                return
            with self.factory() as session:
                try:
                    if case == "contratacion_creada":
                        ids["contratacion_creada"] = str(uuid4())
                        session.add(ContratacionModel(
                            id=ids["contratacion_creada"], expediente_id=ids["expediente"],
                            proveedor_id=ids["proveedor"], proveedor_cuit=ids["cuit"],
                            objeto="Nueva contratación ficticia", importe_original=Decimal("250"),
                            importe_vigente=Decimal("250"), fecha=date(2026, 12, 2),
                            estado="VIGENTE", usuario_responsable="fixture", creada_en=now,
                        ))
                    elif case == "contratacion_modificada":
                        contrato = session.get(ContratacionModel, ids["contratacion"])
                        contrato.importe_vigente = Decimal("1200")
                        session.add(ModificacionContractualModel(
                            id=str(uuid4()), contratacion_id=ids["contratacion"],
                            importe_anterior=Decimal("1000"), importe_nuevo=Decimal("1200"),
                            motivo="Prueba de rollback E21B", fecha_hora=now,
                            usuario_id="fixture",
                        ))
                    elif case == "op_incorporada":
                        session.add(DocumentoModel(
                            expediente_id=ids["expediente"], tipo="OP",
                            nombre_archivo="OP adicional ficticia E21B.pdf",
                            ruta="ficticio/op-adicional.pdf", fecha_carga=now,
                            contratacion_id=ids["contratacion"],
                            importe_bruto_op=Decimal("50"), cuit_op=ids["cuit"],
                            numero_op=f"E21B-{uuid4().hex[:12]}", estado_op="VIGENTE",
                        ))
                    elif case == "op_invalidada":
                        op = session.get(DocumentoModel, ids["documento_secuencia"])
                        op.estado_op = "INVALIDADA"
                        op.motivo_invalidacion_op = "Falla de historial simulada"
                        op.invalidada_en = now
                        op.invalidada_por = "fixture"
                    elif case == "validacion":
                        session.add(ValidacionAdministrativaModel(
                            expediente_id=ids["expediente"], resultado="VALIDADA",
                            usuario="fixture", fecha_validacion=now,
                            motivo_observacion=None,
                            estado_expediente="VALIDADO",
                        ))
                    elif case == "control_proveedor":
                        session.add(ControlProveedorOPModel(
                            id_control=str(uuid4()), expediente_id=ids["expediente"],
                            documento_secuencia=ids["documento_secuencia"],
                            solicitud_intervencion_id=None, seleccion_proveedor_id=None,
                            contratacion_id=ids["contratacion"], estado="COINCIDE",
                            proveedor_cuit_seleccionado=ids["cuit"],
                            proveedor_razon_social_seleccionada="Proveedor Ficticio E21B",
                            cuit_detectado=ids["cuit"], razon_social_detectada="Proveedor Ficticio E21B",
                            advertencias=[], fecha_control=now, modo_analisis="PRUEBA",
                        ))
                    elif case == "disposicion_emitida":
                        ids["disposicion_emitida"] = f"E21B-DISP-{uuid4().hex[:12]}"
                        session.add(DisposicionModel(
                            id_disposicion=str(uuid4()), expediente_id=ids["expediente"],
                            configuracion_uc_id=ids["configuracion"],
                            numero_disposicion=ids["disposicion_emitida"],
                            fecha_emision=now, fondo_interviniente="FONDO_COMPENSADOR",
                            numero_op="E21B-OP-EMISION", numero_liquidacion=None,
                            proveedor="Proveedor Ficticio E21B", cuit=ids["cuit"],
                            importe=Decimal("50"), objeto="Prueba E21B",
                            establecimiento="EP Ficticia", valor_uc_aplicado=Decimal("1"),
                            cantidad_uc=Decimal("50"), procedimiento_contratacion="Prueba",
                            norma_uc="Normativa ficticia", texto_emitido="Documento ficticio",
                            ruta_docx="ficticio/emision.docx",
                            documento_op_secuencia=ids["documento_emision_secuencia"],
                            contratacion_id=ids["contratacion"],
                        ))
                    elif case == "disposicion_formalizada":
                        disposicion = session.get(DisposicionModel, ids["disposicion"])
                        disposicion.fecha_formalizacion = date(2026, 12, 2)
                        disposicion.usuario_registro_formalizacion = "fixture"
                        disposicion.registrado_formalizacion_en = now
                    elif case == "expediente_cerrado":
                        expediente = session.scalar(select(ExpedienteModel).where(
                            ExpedienteModel.id == ids["expediente"]
                        ))
                        expediente.estado = "CERRADO"
                        expediente.fecha_cierre = date(2026, 12, 2)
                        expediente.usuario_registro_cierre = "fixture"
                        expediente.registrado_cierre_en = now
                    elif case == "expediente_archivado":
                        expediente = session.scalar(select(ExpedienteModel).where(
                            ExpedienteModel.id == ids["expediente"]
                        ))
                        expediente.estado = "ARCHIVADO"
                        expediente.fecha_archivo = date(2026, 12, 2)
                        expediente.usuario_registro_archivo = "fixture"
                    with self.assertRaises(DBAPIError) as raised:
                        session.flush()
                        session.flush()
                    self.assertIn("E21B intentional history insert failure", str(raised.exception))
                    session.rollback()
                finally:
                    if session.in_transaction():
                        session.rollback()
            with self.engine.connect() as connection:
                self.assertEqual(connection.execute(text(
                    "select count(*) from historial_expedientes where expediente_id=:id"
                ), {"id": ids["expediente"]}).scalar_one(), 0)
                if case == "contratacion_modificada":
                    self.assertEqual(connection.execute(text(
                        "select importe_vigente from contrataciones where id=:id"
                    ), {"id": ids["contratacion"]}).scalar_one(), Decimal("1000.00"))
                    self.assertEqual(connection.execute(text(
                        "select count(*) from modificaciones_contractuales where contratacion_id=:id"
                    ), {"id": ids["contratacion"]}).scalar_one(), 0)
                elif case == "op_invalidada":
                    self.assertEqual(connection.execute(text(
                        "select estado_op from documentos where secuencia=:seq"
                    ), {"seq": ids["documento_secuencia"]}).scalar_one(), "VIGENTE")
                elif case == "disposicion_formalizada":
                    self.assertIsNone(connection.execute(text(
                        "select fecha_formalizacion from disposiciones where id_disposicion=:id"
                    ), {"id": ids["disposicion"]}).scalar_one())
                elif case == "expediente_cerrado":
                    self.assertEqual(connection.execute(text(
                        "select estado from expedientes where id=:id"
                    ), {"id": ids["expediente"]}).scalar_one(), "PENDIENTE_VALIDACION")
                elif case == "expediente_archivado":
                    self.assertEqual(connection.execute(text(
                        "select estado from expedientes where id=:id"
                    ), {"id": ids["expediente"]}).scalar_one(), "PENDIENTE_VALIDACION")
                else:
                    table_column = {
                        "contratacion_creada": ("contrataciones", "id"),
                        "op_incorporada": ("documentos", "nombre_archivo"),
                        "validacion": ("validaciones_administrativas", "expediente_id"),
                        "control_proveedor": ("controles_proveedor_op", "expediente_id"),
                        "disposicion_emitida": ("disposiciones", "numero_disposicion"),
                    }[case]
                    table, column = table_column
                    value = (
                        ids["contratacion_creada"] if case == "contratacion_creada"
                        else "OP adicional ficticia E21B.pdf" if case == "op_incorporada"
                        else ids["disposicion_emitida"] if case == "disposicion_emitida"
                        else ids["expediente"]
                    )
                    self.assertEqual(connection.execute(text(
                        f"select count(*) from {table} where {column}=:value"
                    ), {"value": value}).scalar_one(), 0)
        finally:
            self._remove_trigger_and_fixture(ids)

    def test_falla_del_historial_revierte_todas_las_operaciones_criticas(self):
        cases = (
            "contratacion_creada",
            "contratacion_modificada",
            "op_incorporada",
            "op_invalidada",
            "validacion",
            "control_proveedor",
            "disposicion_emitida",
            "disposicion_formalizada",
            "expediente_cerrado",
            "expediente_archivado",
            "expediente_reabierto",
        )
        for case in cases:
            with self.subTest(operation=case):
                self._assert_failure_rolls_back(case)

    def test_regularizacion_serializa_duplicados_y_revierte_si_falla_el_historial(self):
        primero, _ = self._seed(con_uc=False)
        segundo, _ = self._seed(con_uc=False)
        ids = [primero["expediente"], segundo["expediente"]]
        repo = PostgresExpedienteRepository(self.factory)
        numero = f"FC03-C1-{uuid4()}"
        ganadores = []

        def asignar(expediente_id):
            try:
                repo.actualizar_numeros(expediente_id, numero, None)
                return expediente_id
            except ValueError as exc:
                self.assertIn("ya está asignado", str(exc))
                return None

        try:
            for estado in ("CERRADO", "ARCHIVADO", "BORRADOR"):
                with self.engine.begin() as connection:
                    connection.execute(text(
                        "update expedientes set estado=:estado, numero_interno='', "
                        "fecha_cierre=case when :cerrado then current_date end, "
                        "usuario_registro_cierre=case when :cerrado then 'fixture' end, "
                        "registrado_cierre_en=case when :cerrado then localtimestamp end "
                        "where id in (:a,:b)"
                    ), {"estado": estado, "cerrado": estado == "CERRADO", "a": ids[0], "b": ids[1]})
                if estado != "BORRADOR":
                    with self.assertRaisesRegex(ValueError, "BORRADOR"):
                        repo.actualizar_numeros(ids[0], numero, None)
            with self.assertRaises(NumeroInternoRequeridoError):
                PostgresValidarExpedientePersistence(self.factory).validar(
                    SimpleNamespace(expediente_id=ids[0])
                )
            with ThreadPoolExecutor(max_workers=2) as executor:
                ganadores = [valor for valor in executor.map(asignar, ids) if valor]
            self.assertEqual(len(ganadores), 1)
            ganador = ganadores[0]
            corregido = repo.actualizar_numeros(ganador, numero + "-CORREGIDO", "GDEBA-1")
            self.assertEqual(corregido.id, ganador)
            self.assertEqual(corregido.numero_gdeba, "GDEBA-1")
            with self.engine.connect() as connection:
                detalles = connection.execute(text(
                    "select detalle from historial_expedientes "
                    "where expediente_id=:id and accion='DATOS_ADMINISTRATIVOS_ACTUALIZADOS'"
                ), {"id": ganador}).scalars().all()
                self.assertEqual(len(detalles), 2)
                self.assertTrue(any(numero + "-CORREGIDO" in detalle for detalle in detalles))
            self._install_failing_history_trigger()
            with self.assertRaises(DBAPIError):
                repo.actualizar_numeros(ganador, numero + "-FALLIDO", None)
            self.assertEqual(repo.obtener_por_id(ganador).numero_interno, corregido.numero_interno)
            self.assertEqual(repo.obtener_por_id(ganador).numero_gdeba, "GDEBA-1")
        finally:
            with self.engine.begin() as connection:
                connection.execute(text(
                    f"drop trigger if exists {FAIL_TRIGGER} on public.historial_expedientes"
                ))
                connection.execute(text(f"drop function if exists public.{FAIL_FUNCTION}()"))
            # El ganador deja evidencia inmutable en la base exclusiva de pruebas.
            for fixture in (primero, segundo):
                if fixture["expediente"] not in ganadores:
                    self._remove_trigger_and_fixture(fixture)

    def test_formalizacion_persiste_con_auditoria_unica_y_actor_autenticado(self):
        ids, now = self._seed()
        connection = self.engine.connect()
        transaccion_exterior = connection.begin()
        factory = sessionmaker(
            bind=connection,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        )
        token = iniciar_contexto_actor()
        try:
            establecer_actor(SimpleNamespace(
                id=ids["usuario"], nombre="Secretario Técnico de prueba"
            ))
            resultado = PostgresFormalizacionDisposicionPersistence(
                factory
            ).formalizar(
                ids["disposicion"], date(2026, 12, 3),
                "Secretario Técnico de prueba", now,
            )
            self.assertEqual(resultado.fecha_formalizacion, date(2026, 12, 3))
            self.assertEqual(
                resultado.usuario_registro_formalizacion,
                "Secretario Técnico de prueba",
            )
            eventos = connection.execute(text("""
                select accion, usuario, usuario_id, entidad_tipo, entidad_id,
                       documento_op_secuencia
                from historial_expedientes
                where expediente_id=:expediente
                  and accion='DISPOSICION_FORMALIZADA'
            """), {"expediente": ids["expediente"]}).mappings().all()
            self.assertEqual(len(eventos), 1)
            self.assertEqual(eventos[0]["usuario"], "Secretario Técnico de prueba")
            self.assertEqual(eventos[0]["usuario_id"], ids["usuario"])
            self.assertEqual(eventos[0]["entidad_tipo"], "DISPOSICION")
            self.assertEqual(eventos[0]["entidad_id"], ids["disposicion"])
            self.assertEqual(
                eventos[0]["documento_op_secuencia"],
                ids["documento_secuencia"],
            )
        finally:
            finalizar_contexto_actor(token)
            transaccion_exterior.rollback()
            connection.close()
            self._remove_trigger_and_fixture(ids)

    def test_persistencia_de_formalizacion_revierte_si_falla_el_historial(self):
        ids, now = self._seed()
        self._install_failing_history_trigger()
        token = iniciar_contexto_actor()
        try:
            establecer_actor(SimpleNamespace(
                id=ids["usuario"], nombre="Secretario Técnico de prueba"
            ))
            with self.assertRaises(DBAPIError) as raised:
                PostgresFormalizacionDisposicionPersistence(
                    self.factory
                ).formalizar(
                    ids["disposicion"], date(2026, 12, 3),
                    "Secretario Técnico de prueba", now,
                )
            self.assertIn(
                "E21B intentional history insert failure", str(raised.exception)
            )
            with self.engine.connect() as connection:
                self.assertIsNone(connection.execute(text(
                    "select fecha_formalizacion from disposiciones where id_disposicion=:id"
                ), {"id": ids["disposicion"]}).scalar_one())
                self.assertEqual(connection.execute(text(
                    "select count(*) from historial_expedientes where expediente_id=:id"
                ), {"id": ids["expediente"]}).scalar_one(), 0)
        finally:
            finalizar_contexto_actor(token)
            self._remove_trigger_and_fixture(ids)


if __name__ == "__main__":
    unittest.main()
