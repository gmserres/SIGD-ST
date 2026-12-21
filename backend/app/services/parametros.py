from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.composition.expediente import session_factory
from app.domain.configuracion_uc import ConfiguracionUC, RangoProcedimientoUC, validar_vigencias_no_superpuestas
from app.infrastructure.database.mappers.configuracion_uc_mapper import a_dominio, a_modelo
from app.infrastructure.database.models.configuracion_uc_model import ConfiguracionUCModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.parametros_model import HistorialConfiguracionModel, ParametrosInstitucionalesModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.schemas.configuracion_uc import ConfiguracionUCSchema, PlanNuevoValorUC
from app.schemas.parametros import ParametrosInstitucionalesRead


def registrar_parametro(session, accion, actor, motivo, anterior, nuevo):
    session.add(HistorialConfiguracionModel(
        accion=accion, usuario_id=actor.id, registrada_en=datetime.now(UTC), motivo=motivo,
        anterior=anterior, nuevo=nuevo,
    ))


class ParametrosInstitucionalesService:
    def __init__(self, fabrica):
        self._fabrica = fabrica

    def obtener(self):
        with self._fabrica() as session:
            return ParametrosInstitucionalesRead.model_validate(session.get(ParametrosInstitucionalesModel, 1))

    def actualizar(self, data, actor):
        with self._fabrica.begin() as session:
            fila = session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
            anterior = ParametrosInstitucionalesRead.model_validate(fila).model_dump()
            nuevo = data.model_dump(exclude={"motivo"})
            if anterior != nuevo:
                for campo, valor in nuevo.items():
                    setattr(fila, campo, valor)
                registrar_parametro(session, "PARAMETROS", actor, data.motivo, anterior, nuevo)
            return ParametrosInstitucionalesRead(**nuevo)

    def historial(self):
        with self._fabrica() as session:
            return [
                dict(accion=h.accion, usuario_id=h.usuario_id, usuario_nombre=nombre, registrada_en=h.registrada_en,
                     motivo=h.motivo, anterior=h.anterior, nuevo=h.nuevo)
                for h, nombre in session.execute(
                    select(HistorialConfiguracionModel, UsuarioModel.nombre)
                    .outerjoin(UsuarioModel, UsuarioModel.id == HistorialConfiguracionModel.usuario_id)
                    .order_by(HistorialConfiguracionModel.id.desc())
                )
            ]

    @staticmethod
    def _modelos_uc(session):
        return session.scalars(select(ConfiguracionUCModel).options(
            selectinload(ConfiguracionUCModel.rangos)
        ).order_by(ConfiguracionUCModel.fecha_inicio_vigencia)).all()

    def consultar_uc(self, fecha=None):
        with self._fabrica() as session:
            return [
                ConfiguracionUCSchema.model_validate(a_dominio(fila))
                for fila in self._modelos_uc(session)
                if fecha is None or (fila.estado == "VIGENTE" and fila.fecha_inicio_vigencia <= fecha
                    and (fila.fecha_fin_vigencia is None or fecha <= fila.fecha_fin_vigencia))
            ]

    @staticmethod
    def _construir_uc(data):
        identificador = str(uuid4())
        rangos = tuple(RangoProcedimientoUC(
            id_rango=str(uuid4()), configuracion_uc_id=identificador, **rango.model_dump(),
        ) for rango in data.rangos)
        return ConfiguracionUC(
            id_configuracion=identificador, estado="VIGENTE", rangos=rangos,
            **data.model_dump(exclude={"rangos", "motivo"}),
        )

    def registrar_uc(self, data, actor):
        configuracion = self._construir_uc(data)
        with self._fabrica.begin() as session:
            session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
            validar_vigencias_no_superpuestas(configuracion, [a_dominio(f) for f in self._modelos_uc(session)])
            session.add(a_modelo(configuracion))
            resultado = ConfiguracionUCSchema.model_validate(configuracion)
            registrar_parametro(session, "ALTA_UC", actor, data.motivo, None, resultado.model_dump(mode="json"))
            return resultado

    @staticmethod
    def _fecha_institucional(parametros):
        return datetime.now(ZoneInfo(parametros.zona_horaria)).date()

    def fecha_institucional(self):
        with self._fabrica() as session:
            return self._fecha_institucional(session.get(ParametrosInstitucionalesModel, 1))

    def _plan_nuevo_valor(self, session, data):
        parametros = session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
        hoy = self._fecha_institucional(parametros)
        if data.fecha_inicio_vigencia < hoy:
            raise ValueError("Los valores retroactivos requieren una definición de Secretaría Técnica.")
        if data.moneda != parametros.moneda:
            raise ValueError("La moneda institucional cambió. Revisá el formulario.")
        modelos = self._modelos_uc(session)
        previa = a_dominio(modelos[-1]) if modelos else None
        fecha_fin = None
        existentes = [a_dominio(modelo) for modelo in modelos]
        if previa:
            if previa.fecha_inicio_vigencia > hoy or data.fecha_inicio_vigencia <= previa.fecha_inicio_vigencia:
                raise ValueError("La fecha coincide con una vigencia existente, se intercala o ya hay un valor futuro programado.")
            if previa.fecha_fin_vigencia is not None or previa.estado != "VIGENTE":
                raise ValueError("La última vigencia está cerrada o inactiva. El caso requiere definición de Secretaría Técnica.")
            fecha_fin = data.fecha_inicio_vigencia - timedelta(days=1)
            self._proteger_referencias_uc(session, previa.id_configuracion, fecha_fin)
            existentes[-1] = replace(previa, fecha_fin_vigencia=fecha_fin)
        identificador = str(uuid4())
        rangos = tuple(replace(rango, id_rango=str(uuid4()), configuracion_uc_id=identificador)
                       for rango in previa.rangos) if previa else ()
        nuevo = ConfiguracionUC(id_configuracion=identificador, fecha_fin_vigencia=None,
                               estado="VIGENTE", rangos=rangos, **data.model_dump())
        validar_vigencias_no_superpuestas(nuevo, existentes)
        return PlanNuevoValorUC(
            anterior=ConfiguracionUCSchema.model_validate(previa) if previa else None,
            fecha_fin_anterior=fecha_fin, nuevo=data, fecha_institucional=hoy,
        ), nuevo

    def previsualizar_valor_uc(self, data):
        with self._fabrica.begin() as session:
            plan, _ = self._plan_nuevo_valor(session, data)
            return plan

    def confirmar_valor_uc(self, esperado, actor):
        with self._fabrica.begin() as session:
            plan, nuevo = self._plan_nuevo_valor(session, esperado.nuevo)
            if plan != esperado:
                raise ValueError("La configuración cambió desde la vista previa. Volvé a revisar la operación.")
            motivo = plan.nuevo.resolucion
            if plan.anterior:
                fila = session.get(ConfiguracionUCModel, plan.anterior.id_configuracion)
                fila.fecha_fin_vigencia = plan.fecha_fin_anterior
                session.flush()
                registrar_parametro(session, "VIGENCIA_UC", actor, motivo,
                    plan.anterior.model_dump(mode="json"),
                    ConfiguracionUCSchema.model_validate(a_dominio(fila)).model_dump(mode="json"))
            session.add(a_modelo(nuevo))
            resultado = ConfiguracionUCSchema.model_validate(nuevo)
            registrar_parametro(session, "ALTA_UC", actor, motivo, None, resultado.model_dump(mode="json"))
            return resultado

    @staticmethod
    def _proteger_referencias_uc(session, identificador, fecha_fin):
        referencias_legacy = session.scalar(select(ExpedienteModel.id).where(
            ExpedienteModel.configuracion_uc_id == identificador,
        ).limit(1))
        contextos = session.scalars(select(DocumentoModel.contexto_uc).where(
            DocumentoModel.contexto_uc["id_configuracion"].as_string() == identificador,
        ))
        if referencias_legacy or any(not c.get("fecha_op") or c["fecha_op"] > fecha_fin.isoformat() for c in contextos):
            raise ValueError("El cierre de vigencia alteraría una configuración ya aplicada a liquidaciones o expedientes.")

    def cerrar_vigencia(self, identificador, data, actor):
        with self._fabrica.begin() as session:
            session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
            modelos = self._modelos_uc(session)
            fila = next((f for f in modelos if f.id_configuracion == identificador), None)
            if fila is None:
                raise KeyError(identificador)
            anterior = a_dominio(fila)
            nueva = replace(anterior, fecha_fin_vigencia=data.fecha_fin_vigencia)
            if anterior == nueva:
                return ConfiguracionUCSchema.model_validate(anterior)
            self._proteger_referencias_uc(session, identificador, data.fecha_fin_vigencia)
            validar_vigencias_no_superpuestas(nueva, [a_dominio(f) for f in modelos])
            fila.fecha_fin_vigencia = nueva.fecha_fin_vigencia
            resultado = ConfiguracionUCSchema.model_validate(nueva)
            registrar_parametro(session, "VIGENCIA_UC", actor, data.motivo,
                ConfiguracionUCSchema.model_validate(anterior).model_dump(mode="json"), resultado.model_dump(mode="json"))
            return resultado


parametros_institucionales_service = ParametrosInstitucionalesService(session_factory)
