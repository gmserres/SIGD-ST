import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.infrastructure.database.session import crear_motor
from app.schemas.configuracion_uc import NuevoValorUC
from app.services.parametros import ParametrosInstitucionalesService


@unittest.skipUnless(os.getenv("SIGD_ST_RUN_PG_INTEGRATION") == "1", "requiere PostgreSQL aislado")
class NuevoValorUCPostgresTest(unittest.TestCase):
    def setUp(self):
        motor = crear_motor(os.environ["SIGD_ST_TEST_DATABASE_URL"], escrituras_de_prueba=True)
        self.addCleanup(motor.dispose)
        conexion = motor.connect()
        self.addCleanup(conexion.close)
        transaccion = conexion.begin()
        self.addCleanup(transaccion.rollback)
        self.conexion = conexion
        self.assertEqual(conexion.execute(text("SELECT current_database(), current_user")).one(),
                         ("sigdst_fc03_upgrade_test", "sigdst_fc03_test"))
        identificador = str(uuid4())
        self.actor = SimpleNamespace(id=identificador)
        conexion.execute(text("""
            INSERT INTO usuarios (id, nombre, email, password_hash, rol, activo, creado_en, actualizado_en)
            VALUES (:id, 'Prueba UC', :email, 'sintetico', 'ADMINISTRADOR', true, now(), now())
        """), {"id": identificador, "email": identificador + "@example.invalid"})
        fabrica = sessionmaker(bind=conexion, join_transaction_mode="create_savepoint")
        self.servicio = ParametrosInstitucionalesService(fabrica)
        reloj = patch.object(self.servicio, "_fecha_institucional", return_value=date(2026, 6, 1))
        self.reloj = reloj.start()
        self.addCleanup(reloj.stop)

    def test_liquidacion_analizada_impide_recortar_su_vigencia(self):
        previo = self.servicio.confirmar_valor_uc(
            self.servicio.previsualizar_valor_uc(self.formulario("2026-06-01")), self.actor,
        )
        self.conexion.execute(text("""
            INSERT INTO expedientes (id, numero_interno, tipo_tramite, estado, establecimiento, objeto, creado)
            VALUES ('adm-uc-exp', 'ADM-UC/2026', 'FONDO_COMPENSADOR', 'BORRADOR', 'EP de prueba', 'Prueba UC', now())
        """))
        self.conexion.execute(text("""
            INSERT INTO documentos (expediente_id, tipo, nombre_archivo, ruta, fecha_carga, contexto_uc)
            VALUES ('adm-uc-exp', 'OP', 'sintetico.pdf', 'test-fixtures/sintetico.pdf', now(),
                    json_build_object('id_configuracion', CAST(:id AS text), 'fecha_op', '2026-07-01'))
        """), {"id": previo.id_configuracion})
        with self.assertRaisesRegex(ValueError, "liquidaciones"):
            self.servicio.previsualizar_valor_uc(self.formulario("2026-07-01"))
        plan = self.servicio.previsualizar_valor_uc(self.formulario("2026-07-02"))
        self.servicio.confirmar_valor_uc(plan, self.actor)
        referencia = self.conexion.execute(text("""
            SELECT contexto_uc FROM documentos WHERE expediente_id='adm-uc-exp'
        """)).scalar_one()
        self.assertEqual(referencia, {"id_configuracion": previo.id_configuracion, "fecha_op": "2026-07-01"})

    def formulario(self, fecha, valor="1677"):
        return NuevoValorUC(
            fecha_inicio_vigencia=fecha, valor_uc=valor, moneda="ARS", resolucion="Norma sintética",
            organismo_emisor="Prueba",
        )

    def test_previsualizacion_alta_cierre_consultas_y_auditoria(self):
        primero = self.servicio.previsualizar_valor_uc(self.formulario("2026-06-01"))
        self.assertIsNone(primero.anterior)
        self.assertEqual(self.servicio.consultar_uc(), [])
        anterior = self.servicio.confirmar_valor_uc(primero, self.actor)
        self.assertEqual(anterior.rangos, ())
        self.conexion.execute(text("""
            INSERT INTO configuraciones_uc_rangos
                (id_rango, configuracion_uc_id, limite_inferior, limite_superior, limite_inferior_inclusivo,
                 limite_superior_inclusivo, procedimiento, articulo, inciso, referencia_normativa, orden)
            VALUES ('adm-rango', :id, 0, 1000, true, false, 'Factura Conformada', '1', 'A', 'Norma de rango', 0)
        """), {"id": anterior.id_configuracion})
        segundo = self.servicio.previsualizar_valor_uc(self.formulario("2026-07-01", "2000"))
        self.assertEqual(segundo.fecha_fin_anterior, date(2026, 6, 30))
        self.assertIsNone(self.servicio.consultar_uc()[0].fecha_fin_vigencia)
        with patch("app.services.parametros.a_modelo", side_effect=RuntimeError("fallo sintético")):
            with self.assertRaisesRegex(RuntimeError, "fallo sintético"):
                self.servicio.confirmar_valor_uc(segundo, self.actor)
        self.assertIsNone(self.servicio.consultar_uc()[0].fecha_fin_vigencia)
        nuevo = self.servicio.confirmar_valor_uc(segundo, self.actor)
        [rango_anterior] = segundo.anterior.rangos
        [rango_nuevo] = nuevo.rangos
        excluir = {"id_rango", "configuracion_uc_id"}
        self.assertEqual(rango_nuevo.model_dump(exclude=excluir), rango_anterior.model_dump(exclude=excluir))
        self.assertEqual(rango_nuevo.configuracion_uc_id, nuevo.id_configuracion)
        self.assertEqual(rango_nuevo.limite_superior * nuevo.valor_uc, 2000000)
        self.assertEqual(self.servicio.consultar_uc(date(2026, 6, 30))[0].id_configuracion, anterior.id_configuracion)
        self.assertEqual(self.servicio.consultar_uc(date(2026, 7, 1))[0].id_configuracion, nuevo.id_configuracion)
        with self.assertRaisesRegex(ValueError, "futuro"):
            self.servicio.confirmar_valor_uc(segundo, self.actor)
        self.assertEqual([item["accion"] for item in self.servicio.historial()],
                         ["ALTA_UC", "VIGENCIA_UC", "ALTA_UC"])
        self.assertTrue(all(item["usuario_id"] == self.actor.id for item in self.servicio.historial()))
        with self.assertRaises(IntegrityError), self.conexion.begin_nested():
            self.conexion.execute(text("""
                INSERT INTO configuraciones_uc (id_configuracion, fecha_inicio_vigencia, valor_uc,
                    moneda, resolucion, organismo_emisor, estado)
                VALUES ('solapada', '2026-06-30', 1, 'ARS', 'Prueba', 'Prueba', 'VIGENTE')
            """))

    def test_confirmaciones_concurrentes_persisten_un_solo_valor(self):
        motor = self.conexion.engine
        actor = SimpleNamespace(id=str(uuid4()))
        esquema = "adm_uc_" + uuid4().hex
        with motor.begin() as conexion:
            conexion.exec_driver_sql(f"CREATE SCHEMA {esquema}")
            for tabla in ("configuraciones_uc", "configuraciones_uc_rangos", "historial_configuracion", "parametros_institucionales"):
                conexion.exec_driver_sql(
                    f"CREATE TABLE {esquema}.{tabla} (LIKE public.{tabla} INCLUDING CONSTRAINTS INCLUDING INDEXES)"
                )
            conexion.exec_driver_sql(f"ALTER TABLE {esquema}.historial_configuracion ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY")
            conexion.exec_driver_sql(f"INSERT INTO {esquema}.parametros_institucionales SELECT * FROM public.parametros_institucionales")
        aislado = motor.execution_options(schema_translate_map={None: esquema})
        servicio = ParametrosInstitucionalesService(sessionmaker(bind=aislado))

        def confirmar(plan):
            try:
                return servicio.confirmar_valor_uc(plan, actor).id_configuracion
            except ValueError:
                return None

        try:
            with patch.object(servicio, "_fecha_institucional", return_value=date(2026, 6, 1)):
                planes = [servicio.previsualizar_valor_uc(self.formulario("2026-06-01", valor))
                          for valor in ("1700", "1800")]
                with ThreadPoolExecutor(max_workers=2) as ejecutor:
                    resultados = list(ejecutor.map(confirmar, planes))
            self.assertEqual(sum(resultado is not None for resultado in resultados), 1)
            self.assertEqual(len(servicio.consultar_uc()), 1)
        finally:
            with motor.begin() as conexion:
                conexion.exec_driver_sql(f"DROP SCHEMA {esquema} CASCADE")
