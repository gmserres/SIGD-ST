from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select

from app.core.actor_context import obtener_actor_actual
from app.domain.finalizacion_expediente import ESTADOS_TERMINALES_ORDINARIOS, ExpedienteTerminalError
from app.infrastructure.database.mappers.control_proveedor_op_mapper import documento_id_a_secuencia
from app.infrastructure.database.models.borrador_disposicion_model import BorradorDisposicionModel
from app.infrastructure.database.models.disposicion_model import DisposicionModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.repositories.borrador_disposicion_repository import ConflictoBorradorDisposicionError
from app.schemas.disposicion import DisposicionRead


def seleccionar_borrador(expediente_id, secuencia):
    return select(BorradorDisposicionModel).where(
        BorradorDisposicionModel.expediente_id == expediente_id,
        BorradorDisposicionModel.documento_secuencia == secuencia,
    )


class PostgresBorradorDisposicionRepository:
    def __init__(self, sesiones):
        self._sesiones = sesiones

    @staticmethod
    def _leer(sesion, modelo):
        usuario = sesion.get(UsuarioModel, modelo.actualizado_por)
        return DisposicionRead.model_validate({
            **modelo.contenido,
            "id_borrador": modelo.id,
            "version": modelo.version,
            "estado": modelo.estado,
            "huella_origen": modelo.huella_origen,
            "creado": modelo.creado,
            "actualizado": modelo.actualizado,
            "creado_por": modelo.creado_por,
            "actualizado_por": modelo.actualizado_por,
            "actualizado_por_nombre": usuario.nombre if usuario is not None else None,
            "modificado_manualmente": modelo.modificado_manualmente,
        })

    def obtener(self, expediente_id, documento_id):
        with self._sesiones() as sesion:
            modelo = sesion.scalar(seleccionar_borrador(
                expediente_id, documento_id_a_secuencia(documento_id),
            ))
            return self._leer(sesion, modelo) if modelo is not None else None

    def guardar(self, borrador, *, version, accion):
        usuario = getattr(obtener_actor_actual(), "id", None)
        if not usuario:
            raise ConflictoBorradorDisposicionError("Se requiere un usuario autenticado.")
        expediente_id = borrador.expediente_id
        secuencia = documento_id_a_secuencia(borrador.documento_op_id)
        with self._sesiones.begin() as sesion:
            expediente = sesion.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id,
            ).with_for_update())
            documento = sesion.get(DocumentoModel, secuencia, with_for_update=True)
            if expediente is None or documento is None or documento.expediente_id != expediente_id or documento.tipo.upper() != "OP" or documento.estado_op != "VIGENTE":
                raise ConflictoBorradorDisposicionError("La Liquidación de Pago ya no está vigente en el expediente.")
            if expediente.estado in ESTADOS_TERMINALES_ORDINARIOS:
                raise ExpedienteTerminalError(expediente_id, expediente.estado)
            emitida = sesion.scalar(select(DisposicionModel.id_disposicion).where(
                DisposicionModel.documento_op_secuencia == secuencia,
            ))
            if emitida is not None:
                raise ConflictoBorradorDisposicionError("La Liquidación de Pago ya tiene una disposición emitida.")
            modelo = sesion.scalar(seleccionar_borrador(expediente_id, secuencia).with_for_update())
            ahora = datetime.now(timezone.utc)
            if modelo is None:
                if version is not None:
                    raise ConflictoBorradorDisposicionError("El borrador ya no está disponible.")
                modelo = BorradorDisposicionModel(
                    id=str(uuid4()), expediente_id=expediente_id, documento_secuencia=secuencia,
                    version=1, creado=ahora, creado_por=usuario, estado="BORRADOR_PLANTILLA",
                )
                sesion.add(modelo)
            elif version is None and accion == "BORRADOR_DISPOSICION_GENERADO":
                return self._leer(sesion, modelo)
            elif modelo.version != version or modelo.estado == "EMITIDO":
                raise ConflictoBorradorDisposicionError("El borrador cambió. Volvé a consultarlo.")
            else:
                modelo.version += 1
            modelo.contenido = borrador.model_dump(mode="json", exclude={
                "id_borrador", "version", "estado", "creado", "actualizado",
                "creado_por", "actualizado_por", "actualizado_por_nombre", "modificado_manualmente",
            })
            modelo.huella_origen = borrador.huella_origen
            modelo.modificado_manualmente = borrador.modificado_manualmente
            modelo.actualizado = ahora
            modelo.actualizado_por = usuario
            modelo.accion_historial = accion
            sesion.flush()
            return self._leer(sesion, modelo)
