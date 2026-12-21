from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    Depends,
)
from typing import Annotated
from datetime import date, datetime
from fastapi.responses import FileResponse, PlainTextResponse
from pathlib import Path

from app.core.storage import STORAGE_ROOT, guardar_upload, resolver_archivo_privado
from app.domain.estados import EstadoExpediente
from app.domain.roles import RolUsuario
from app.schemas.analisis_op import AnalisisOPRead
from app.schemas.control_proveedor_op import ControlProveedorOPRead
from app.schemas.control_proveedor_op_registro import (
    ControlProveedorOPRegistroRead,
)
from app.schemas.documento import DocumentoCreate, DocumentoRead
from app.schemas.disposicion import (
    DisposicionEmitirCreate,
    DisposicionEmitidaRead,
    DisposicionRead,
    DisposicionUpdate,
)
from app.schemas.checklist_fisico import ChecklistFisicoCreate, ChecklistFisicoRead
from app.schemas.expediente import ExpedienteCreate, ExpedienteRead, ExpedienteUpdate
from app.schemas.firma import RegistroFirmaCreate
from app.schemas.archivo import RegistroArchivoCreate
from app.schemas.historial import HistorialRead
from app.schemas.timeline_expediente import EventoTimelineExpedienteRead
from app.schemas.proxima_accion_expediente import ProximaAccionExpedienteRead
from app.schemas.habilitacion_proveedor_op import (
    HabilitacionProveedorOPRead,
)
from app.schemas.parametros import ParametrosInstitucionalesRead, ParametrosInstitucionalesUpdate
from app.schemas.texto_documento import TextoDocumentoRead
from app.schemas.validacion import (
    ValidacionAdministrativaRead,
    ValidacionExpedienteRead,
)
from app.schemas.validacion_observada import ValidacionObservadaCreate
from app.composition.analisis_op import analisis_op_service
from app.composition.contrataciones import contrataciones_service
from app.services.contrataciones import ContratacionConflictoError
from app.core.security import requerir_responsable_contractual, usuario_actual
from app.core.actor_context import obtener_actor_actual
from app.schemas.auth import UsuarioRead
from app.schemas.contratacion import AsociacionContractualCreate, IdentificacionOPCreate
from app.composition.control_proveedor_op import (
    control_proveedor_op_service,
    registrar_control_proveedor_op_service,
)
from app.composition.habilitacion_proveedor_op import (
    evaluar_habilitacion_proveedor_op_service,
)
from app.composition.proxima_accion_expediente import (
    proxima_accion_expediente_service,
)
from app.composition.disposicion import (
    evaluador_habilitacion_disposicion,
    consulta_disposicion_service,
    disposicion_docx_service,
    emision_disposicion_service,
    registro_firma_service,
    registro_archivo_service,
)
from app.application.configuracion_uc.obtener_configuracion_uc_vigente import (
    ConfiguracionUCVigenteNoEncontradaError,
)
from app.services.analisis_op import (
    ArchivoOPNoAnalizableError,
    ContextoUCOPError,
    ArchivoOPNoDisponibleError,
    ConfiguracionUCNoAsociadaError,
    ConfiguracionUCHistoricaNoEncontradaError,
    DocumentoNoEsOPError,
    DocumentoOPExpedienteInconsistenteError,
    DocumentoOPNoEncontradoError,
)
from app.composition.documento import documento_service
from app.domain.disposicion import normalizar_numero_disposicion
from app.services.disposicion_docx import ComprobantesWordInconsistentesError
from app.services.disposiciones import (
    BorradorDisposicionLegacyDeshabilitadoError,
    BorradorDisposicionNoHabilitadoError,
    BorradorDisposicionObsoletoError,
    DisposicionOPAmbiguaError,
    DisposicionOPNoEncontradaError,
    disposicion_service,
)
from app.repositories.borrador_disposicion_repository import ConflictoBorradorDisposicionError
from app.repositories.disposicion_repository import (
    DisposicionExpedienteAmbiguoError,
    DisposicionYaRegistradaError,
)
from app.repositories.control_proveedor_op_repository import (
    SeleccionControlObsoletaError,
)
from app.repositories.emitir_disposicion_persistence import (
    ContextoEmisionObsoletoError,
    EstadoExpedienteIncompatibleError,
    ExpedienteNoEncontradoAlEmitirError,
)
from app.services.consulta_disposicion import (
    DisposicionEmitidaNoEncontradaError,
)
from app.services.emision_disposicion import (
    EmisionDisposicionError,
    EmisionProveedorOPNoHabilitadoError,
)
from app.repositories.registrar_firma_persistence import (
    DisposicionEmitidaNoEncontradaAlFirmarError,
    EstadoExpedienteIncompatibleParaFirmaError,
    ExpedienteNoEncontradoAlRegistrarFirmaError,
    FechaFirmaAnteriorAEmisionError,
    FirmaYaRegistradaError,
)
from app.services.registro_firma import FechaFirmaFuturaError
from app.repositories.registrar_archivo_persistence import (
    ArchivoYaRegistradoError,
    CierreIrregularAlArchivarError,
    EstadoExpedienteIncompatibleParaArchivoError,
    ExpedienteNoEncontradoAlRegistrarArchivoError,
    FechaArchivoAnteriorAFirmaError,
    FechaArchivoAnteriorAFinalizacionError,
    FirmaAusenteOInconsistenteAlArchivarError,
)
from app.services.registro_archivo import FechaArchivoFuturaError
from app.composition.checklist_fisico import checklist_fisico_service
from app.composition.expediente import expediente_repository, expediente_service
from app.schemas.expediente import NumerosExpediente
from app.services.expedientes import (
    EscrituraNumeroDisposicionLegacyDeshabilitadaError,
)
from app.composition.validacion import validacion_service
from app.composition.timeline_expediente import timeline_expediente_service
from app.services.historial import historial_service
from app.services.parametros import parametros_institucionales_service
from app.schemas.parametros import CierreVigenciaUC
from app.schemas.configuracion_uc import (
    ConfiguracionUCSchema, ConfirmacionValorUC, NuevoValorUC, PlanNuevoValorUC,
)
from app.services.texto_documento import texto_documento_service
from app.composition.finalizacion_expediente import finalizacion_expediente_service
from app.repositories.finalizacion_expediente_persistence import (
    FechaCierreAnteriorAFormalizacionError,
    FechaDesistimientoAnteriorACreacionError,
    FinalizacionExpedienteError,
)
from app.schemas.finalizacion_expediente import (
    CierreExpedienteCreate,
    DesistimientoExpedienteCreate,
    ReaperturaExpedienteCreate,
    HabilitacionCierreRead,
    HabilitacionDesistimientoRead,
)
from app.services.finalizacion_expediente import FechaFinalizacionFuturaError
from app.domain.finalizacion_expediente import ESTADOS_TERMINALES_ORDINARIOS, ExpedienteTerminalError

router = APIRouter()


def _aplicar_bloqueos_deterministicos(
    analisis: AnalisisOPRead,
    bloqueos: list[str],
    advertencias: list[str],
) -> AnalisisOPRead:
    analisis.bloqueos_deterministicos = list(dict.fromkeys(bloqueos))
    analisis.advertencias_deterministicas = list(dict.fromkeys(advertencias))
    if analisis.bloqueos_deterministicos:
        prefijos_no_autoritativos = (
            "Prioridad de revisión:",
            "Riesgo administrativo:",
            "Acción sugerida:",
            "Recomendación IA:",
        )
        analisis.validaciones = [
            item for item in getattr(analisis, "validaciones", [])
            if not item.startswith(prefijos_no_autoritativos)
        ]
        analisis.validaciones.extend([
            "Prioridad de revisión: ALTA.",
            "Riesgo administrativo: ALTO por bloqueo determinístico.",
            "Acción sugerida: resolver los bloqueos determinísticos antes de continuar.",
            "Recomendación IA: no continuar mientras exista un bloqueo determinístico.",
        ])
    return analisis


def _usuario_autenticado_legible() -> str:
    actor = obtener_actor_actual()
    return getattr(actor, "nombre", None) or "sistema"


def _verificar_expediente_mutable(expediente_id: str):
    expediente = obtener_expediente(expediente_id)
    if getattr(expediente, "estado", None) in ESTADOS_TERMINALES_ORDINARIOS:
        raise ExpedienteTerminalError(expediente_id, expediente.estado)
    return expediente


def _error_finalizacion(exc: Exception) -> HTTPException:
    if isinstance(exc, KeyError):
        return HTTPException(status_code=404, detail="Expediente no encontrado")
    if isinstance(exc, (
        FechaFinalizacionFuturaError,
        FechaCierreAnteriorAFormalizacionError,
        FechaDesistimientoAnteriorACreacionError,
    )):
        return HTTPException(status_code=422, detail=str(exc))
    return HTTPException(status_code=409, detail=str(exc))


@router.get(
    "/{expediente_id}/habilitacion-cierre",
    response_model=HabilitacionCierreRead,
)
def consultar_habilitacion_cierre(expediente_id: str):
    try:
        return finalizacion_expediente_service.habilitacion_cierre(expediente_id)
    except KeyError as exc:
        raise _error_finalizacion(exc) from exc


@router.get(
    "/{expediente_id}/habilitacion-desistimiento",
    response_model=HabilitacionDesistimientoRead,
)
def consultar_habilitacion_desistimiento(expediente_id: str):
    try:
        return finalizacion_expediente_service.habilitacion_desistimiento(expediente_id)
    except KeyError as exc:
        raise _error_finalizacion(exc) from exc


@router.post("/{expediente_id}/cierre", response_model=ExpedienteRead)
def cerrar_expediente(expediente_id: str, data: CierreExpedienteCreate):
    try:
        resultado = finalizacion_expediente_service.cerrar(expediente_id, data)
        historial_service.registrar(
            expediente_id, "EXPEDIENTE_CERRADO",
            fecha_administrativa=data.fecha_cierre,
            entidad_tipo="EXPEDIENTE", entidad_id=expediente_id,
        )
        return resultado
    except (KeyError, FinalizacionExpedienteError, FechaFinalizacionFuturaError) as exc:
        raise _error_finalizacion(exc) from exc


@router.post("/{expediente_id}/desistimiento", response_model=ExpedienteRead)
def desistir_expediente(expediente_id: str, data: DesistimientoExpedienteCreate):
    try:
        resultado = finalizacion_expediente_service.desistir(expediente_id, data)
        historial_service.registrar(
            expediente_id,
            "EXPEDIENTE_DESISTIDO",
            detalle=data.motivo_desistimiento,
            fecha_administrativa=data.fecha_desistimiento,
            entidad_tipo="EXPEDIENTE", entidad_id=expediente_id,
            motivo=data.motivo_desistimiento,
        )
        return resultado
    except (KeyError, FinalizacionExpedienteError, FechaFinalizacionFuturaError) as exc:
        raise _error_finalizacion(exc) from exc


@router.post("/{expediente_id}/reapertura", response_model=ExpedienteRead)
def reabrir_expediente(
    expediente_id: str,
    data: ReaperturaExpedienteCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        resultado = finalizacion_expediente_service.reabrir(expediente_id, data)
        historial_service.registrar(
            expediente_id,
            "EXPEDIENTE_REABIERTO",
            fecha_administrativa=datetime.now().date(),
            entidad_tipo="EXPEDIENTE",
            entidad_id=expediente_id,
            motivo=data.motivo,
        )
        return resultado
    except (KeyError, FinalizacionExpedienteError) as exc:
        raise _error_finalizacion(exc) from exc


def _eliminar_archivo_guardado(ruta_relativa: str) -> None:
    ruta = Path(__file__).resolve().parents[3] / ruta_relativa
    try:
        ruta.unlink(missing_ok=True)
    except OSError:
        pass


@router.get("/administracion/parametros", response_model=ParametrosInstitucionalesRead)
def obtener_parametros_institucionales():
    return parametros_institucionales_service.obtener()


@router.put("/administracion/parametros", response_model=ParametrosInstitucionalesRead)
def actualizar_parametros_institucionales(
    data: ParametrosInstitucionalesUpdate, actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    return parametros_institucionales_service.actualizar(data, actor)


@router.get("/administracion/configuracion/historial", dependencies=[Depends(requerir_responsable_contractual)])
def historial_configuracion():
    return parametros_institucionales_service.historial()


@router.get("/administracion/uc", response_model=list[ConfiguracionUCSchema])
def consultar_uc(fecha: date | None = None):
    return parametros_institucionales_service.consultar_uc(fecha)


@router.get("/administracion/uc/fecha-institucional", response_model=date)
def fecha_institucional_uc():
    return parametros_institucionales_service.fecha_institucional()


@router.post("/administracion/uc/previsualizacion", response_model=PlanNuevoValorUC,
             dependencies=[Depends(requerir_responsable_contractual)])
def previsualizar_valor_uc(data: NuevoValorUC):
    try:
        return parametros_institucionales_service.previsualizar_valor_uc(data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/administracion/uc", status_code=201, response_model=ConfiguracionUCSchema)
def confirmar_valor_uc(data: ConfirmacionValorUC, actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)]):
    try:
        return parametros_institucionales_service.confirmar_valor_uc(data.plan, actor)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.patch("/administracion/uc/{identificador}/vigencia", response_model=ConfiguracionUCSchema)
def cerrar_vigencia_uc(identificador: str, data: CierreVigenciaUC,
                       actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)]):
    try:
        return parametros_institucionales_service.cerrar_vigencia(identificador, data, actor)
    except KeyError as exc:
        raise HTTPException(404, "Configuración UC inexistente.") from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc



@router.post("", response_model=ExpedienteRead)
def crear_expediente(
    data: ExpedienteCreate,
    actor: Annotated[UsuarioRead, Depends(usuario_actual)],
):
    if data.tipo_tramite == "FONDO_COMPENSADOR" and not data.contrataciones:
        raise HTTPException(status_code=422, detail="Debe registrar al menos una contratación para crear un expediente de Fondo Compensador.")
    if data.contrataciones and actor.rol not in (RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO):
        raise HTTPException(status_code=403, detail="Sólo Administrador o Secretario Técnico puede registrar contrataciones.")
    try:
        expediente = expediente_service.crear(data, actor.id)
    except EscrituraNumeroDisposicionLegacyDeshabilitadaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    historial_service.registrar(expediente.id, "EXPEDIENTE_CREADO", detalle=f"Expediente {expediente.numero_interno}")
    return expediente


@router.get("", response_model=list[ExpedienteRead])
def listar_expedientes():
    return expediente_service.listar()


@router.get(
    "/proximas-acciones",
    response_model=list[ProximaAccionExpedienteRead],
)
def listar_proximas_acciones():
    return proxima_accion_expediente_service.listar()


@router.get(
    "/{expediente_id}/proxima-accion",
    response_model=ProximaAccionExpedienteRead,
)
def obtener_proxima_accion(expediente_id: str):
    try:
        return proxima_accion_expediente_service.obtener(expediente_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado") from exc


@router.get("/{expediente_id}", response_model=ExpedienteRead)
def obtener_expediente(expediente_id: str):
    try:
        return expediente_service.obtener(expediente_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado") from exc


@router.put("/{expediente_id}", response_model=ExpedienteRead)
def actualizar_expediente(expediente_id: str, data: ExpedienteUpdate):
    try:
        expediente = expediente_service.actualizar(expediente_id, data)
        historial_service.registrar(expediente_id, "EXPEDIENTE_ACTUALIZADO")
        return expediente
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.put("/{expediente_id}/datos-administrativos", response_model=ExpedienteRead)
def actualizar_datos_administrativos(
    expediente_id: str,
    data: NumerosExpediente,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        expediente = expediente_repository.actualizar_numeros(
            expediente_id, data.numero_interno, data.numero_gdeba,
            **({"ejercicio": data.ejercicio} if data.ejercicio is not None else {}),
        )
        return ExpedienteRead.model_validate(expediente, from_attributes=True)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{expediente_id}/documentos", response_model=DocumentoRead)
def agregar_documento(expediente_id: str, data: DocumentoCreate):
    if data.tipo.strip().upper() == "OP":
        raise HTTPException(
            status_code=409,
            detail="Las Liquidaciones de Pago deben cargarse como archivo para aplicar asociación y controles económicos.",
        )
    obtener_expediente(expediente_id)
    documento = documento_service.agregar(expediente_id, data)
    historial_service.registrar(expediente_id, "DOCUMENTO_AGREGADO", detalle=f"{documento.tipo}: {documento.nombre_archivo}")
    return documento


@router.post("/{expediente_id}/documentos/upload", response_model=DocumentoRead)
async def subir_documento(
    expediente_id: str,
    tipo: str = Form(...),
    observaciones: str | None = Form(default=None),
    file: UploadFile = File(...),
):
    if tipo.strip().upper() == "OP":
        raise HTTPException(
            status_code=409,
            detail="Las Liquidaciones de Pago deben cargarse por el endpoint específico para asociarlas a una contratación.",
        )
    obtener_expediente(expediente_id)
    nombre_original, ruta_relativa, tamano_bytes, mime_type = await guardar_upload(expediente_id, file, tipo.lower())
    try:
        documento = documento_service.agregar(
            expediente_id,
            DocumentoCreate(
                tipo=tipo,
                nombre_archivo=nombre_original,
                ruta=ruta_relativa,
                observaciones=observaciones,
                tamano_bytes=tamano_bytes,
                mime_type=mime_type,
            ),
        )
    except Exception:
        _eliminar_archivo_guardado(ruta_relativa)
        raise
    historial_service.registrar(expediente_id, "DOCUMENTO_CARGADO", detalle=f"{tipo}: {nombre_original}")
    return documento


@router.get("/{expediente_id}/documentos", response_model=list[DocumentoRead])
def listar_documentos(expediente_id: str):
    obtener_expediente(expediente_id)
    return documento_service.listar_por_expediente(expediente_id)


def _obtener_documento_o_404(expediente_id: str, documento_id: str) -> DocumentoRead:
    obtener_expediente(expediente_id)
    documento = documento_service.obtener(expediente_id, documento_id)
    if documento is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    return documento


@router.get("/{expediente_id}/documentos/{documento_id}/descargar")
def descargar_documento(expediente_id: str, documento_id: str):
    documento = _obtener_documento_o_404(expediente_id, documento_id)
    ruta = resolver_archivo_privado(
        Path(__file__).resolve().parents[3] / documento.ruta, STORAGE_ROOT, expediente_id
    )
    if ruta is None:
        raise HTTPException(status_code=404, detail="Archivo físico no encontrado")
    return FileResponse(
        path=ruta, filename=documento.nombre_archivo,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/{expediente_id}/documentos/{documento_id}/vista-previa")
def vista_previa_documento(expediente_id: str, documento_id: str):
    documento = _obtener_documento_o_404(expediente_id, documento_id)
    ruta = resolver_archivo_privado(
        Path(__file__).resolve().parents[3] / documento.ruta, STORAGE_ROOT, expediente_id
    )
    if ruta is None:
        raise HTTPException(status_code=404, detail="Archivo físico no encontrado")
    with ruta.open("rb") as archivo:
        es_pdf = b"%PDF-" in archivo.read(1024)
    if not es_pdf:
        raise HTTPException(status_code=415, detail="La vista previa está disponible únicamente para archivos PDF.")
    return FileResponse(
        path=ruta, media_type="application/pdf", filename=documento.nombre_archivo,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/{expediente_id}/documentos/{documento_id}/texto", response_model=TextoDocumentoRead)
def extraer_texto_documento(expediente_id: str, documento_id: str):
    _obtener_documento_o_404(expediente_id, documento_id)
    texto = texto_documento_service.extraer(expediente_id, documento_id)
    historial_service.registrar(expediente_id, "TEXTO_DOCUMENTO_EXTRAIDO", detalle=documento_id)
    return texto


@router.post("/{expediente_id}/documentos/op", response_model=DocumentoRead)
async def cargar_op(
    expediente_id: str,
    file: UploadFile = File(...),
    contratacion_id: Annotated[str | None, Form()] = None,
):
    obtener_expediente(expediente_id)

    nombre_original, ruta_relativa, tamano_bytes, mime_type = await guardar_upload(expediente_id, file, "op")
    try:
        documento = documento_service.agregar_op(
            expediente_id,
            DocumentoCreate(
                tipo="OP",
                nombre_archivo=nombre_original,
                ruta=ruta_relativa,
                observaciones=(
                    "Liquidación de Pago incorporada desde la ficha "
                    "del expediente."
                ),
                tamano_bytes=tamano_bytes,
                mime_type=mime_type,
                contratacion_id=contratacion_id,
            ),
        )
    except ValueError as exc:
        _eliminar_archivo_guardado(ruta_relativa)
        raise _traducir_error_carga_op(exc) from exc
    except Exception:
        _eliminar_archivo_guardado(ruta_relativa)
        raise
    historial_service.registrar(expediente_id, "OP_CARGADA", detalle=documento.nombre_archivo)
    return documento


def _analizar_op_o_conflicto(
    expediente_id: str,
    *,
    reconstruir: bool = False,
) -> AnalisisOPRead:
    try:
        if reconstruir:
            return analisis_op_service.reconstruir(expediente_id)
        return analisis_op_service.analizar(expediente_id)
    except ConfiguracionUCVigenteNoEncontradaError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "No existe una Configuración UC vigente para analizar "
                    "la Liquidación de Pago."
                ],
            },
        ) from exc
    except ConfiguracionUCHistoricaNoEncontradaError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "La referencia histórica de Configuración UC "
                    "no pudo ser recuperada."
                ],
            },
        ) from exc
    except (ConfiguracionUCNoAsociadaError, ContextoUCOPError) as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "Ejecute el análisis de la Liquidación de Pago para asociar "
                    "la Configuración UC correspondiente."
                ],
            },
        ) from exc


def _verificar_op_legible_para_disposicion(expediente_id: str) -> AnalisisOPRead:
    analisis = _analizar_op_o_conflicto(expediente_id)

    if not analisis.op_detectada:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": "No se puede continuar sin una Liquidación de Pago.",
                "errores": ["Falta incorporar la Liquidación de Pago."],
            },
        )

    if analisis.modo == "EXTRACCION_FALLIDA":
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": (
                    "La Liquidación de Pago fue incorporada al expediente, pero no "
                    "fue posible extraer la información necesaria para generar "
                    "la disposición."
                ),
                "errores": [
                    "No fue posible leer correctamente el contenido de la Orden "
                    "de Pago."
                ],
            },
        )

    return analisis


@router.post(
    "/{expediente_id}/analizar-op",
    response_model=AnalisisOPRead,
    deprecated=True,
)
def analizar_op(
    expediente_id: str,
    actor: Annotated[UsuarioRead | None, Depends(usuario_actual)] = None,
):
    expediente = _verificar_expediente_mutable(expediente_id)
    if expediente.tipo_tramite == "FONDO_COMPENSADOR":
        documentos_op = [
            documento
            for documento in documento_service.listar_por_expediente(expediente_id)
            if documento.tipo.upper() == "OP"
            and documento.estado_op != "INVALIDADA"
        ]
        if documentos_op:
            # El análisis legado era solo una vista previa: reconocía el número
            # en el PDF, pero no lo persistía en el documento que consulta el
            # control contractual. Reutilizar el análisis direccionado y su
            # persistencia protegida para la OP activa más antigua.
            return analizar_documento_op(
                expediente_id,
                documentos_op[0].id,
                actor,
            )
    if not validacion_service.tiene_op(expediente_id):
        historial_service.registrar(expediente_id, "ANALISIS_OP_BLOQUEADO", detalle="No existe OP cargada.")
    analisis = _analizar_op_o_conflicto(expediente_id)
    if analisis.modo == "EXTRACCION_FALLIDA":
        historial_service.registrar(
            expediente_id,
            "ANALISIS_OP_FALLIDO",
            detalle=(
                "No fue posible leer correctamente el contenido de la Orden "
                "de Pago."
            ),
        )
    else:
        historial_service.registrar(expediente_id, "OP_ANALIZADA_IA", detalle=f"Modo {analisis.modo}")
    return analisis


def _analizar_documento_op_o_error(
    expediente_id: str,
    documento_id: str,
    *,
    reconstruir: bool = False,
) -> AnalisisOPRead:
    try:
        if reconstruir:
            return analisis_op_service.reconstruir_documento(
                expediente_id,
                documento_id,
            )
        return analisis_op_service.analizar_documento(
            expediente_id,
            documento_id,
            diferir_configuracion=True,
        )
    except DocumentoOPNoEncontradoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoOPExpedienteInconsistenteError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


    except DocumentoNoEsOPError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ArchivoOPNoDisponibleError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ArchivoOPNoAnalizableError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ConfiguracionUCVigenteNoEncontradaError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "No existe una Configuración UC vigente para analizar "
                    "la Liquidación de Pago."
                ],
            },
        ) from exc
    except ConfiguracionUCHistoricaNoEncontradaError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "La referencia histórica de Configuración UC "
                    "no pudo ser recuperada."
                ],
            },
        ) from exc
    except (ConfiguracionUCNoAsociadaError, ContextoUCOPError) as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": str(exc),
                "errores": [
                    "Ejecute el análisis explícito de la Liquidación de Pago "
                    "seleccionada para asociar la Configuración UC."
                ],
            },
        ) from exc


def _traducir_error_carga_op(exc: ValueError) -> HTTPException:
    return HTTPException(status_code=409, detail=str(exc))


@router.get(
    "/{expediente_id}/analisis-op",
    response_model=AnalisisOPRead,
    deprecated=True,
)
def obtener_analisis_op(expediente_id: str):
    obtener_expediente(expediente_id)
    analisis = _analizar_op_o_conflicto(expediente_id, reconstruir=True)
    documentos_op = [
        documento for documento in documento_service.listar_por_expediente(expediente_id)
        if documento.tipo.upper() == "OP" and documento.estado_op != "INVALIDADA"
    ]
    bloqueos: list[str] = []
    advertencias: list[str] = []
    for documento in documentos_op:
        try:
            analisis_op = analisis_op_service.reconstruir_documento(
                expediente_id, documento.id
            )
            bloqueos_op, advertencias_op = contrataciones_service.diagnosticar_analisis_op(
                expediente_id, documento.id, analisis_op
            )
            bloqueos.extend(bloqueos_op)
            advertencias.extend(advertencias_op)
        except (KeyError, HTTPException):
            bloqueos.append(
                f"No se pudo verificar determinísticamente la Liquidación de Pago {documento.numero_op or documento.id}."
            )
    return _aplicar_bloqueos_deterministicos(analisis, bloqueos, advertencias)


@router.post(
    "/{expediente_id}/documentos/{documento_id}/analisis-op",
    response_model=AnalisisOPRead,
)
def analizar_documento_op(
    expediente_id: str,
    documento_id: str,
    actor: Annotated[UsuarioRead | None, Depends(usuario_actual)] = None,
):
    _verificar_expediente_mutable(expediente_id)
    documento_previo = documento_service.obtener(expediente_id, documento_id)
    if getattr(documento_previo, "estado_op", None) == "INVALIDADA":
        raise HTTPException(status_code=409, detail="La Liquidación de Pago está invalidada.")
    analisis = _analizar_documento_op_o_error(
        expediente_id,
        documento_id,
    )
    if isinstance(analisis, AnalisisOPRead):
        try:
            advertencia_razon_social = contrataciones_service.registrar_analisis_op(
                expediente_id, documento_id, analisis, actor,
            )
        except ContratacionConflictoError as exc:
            bloqueos, advertencias = contrataciones_service.diagnosticar_analisis_op(
                expediente_id, documento_id, analisis
            )
            _aplicar_bloqueos_deterministicos(
                analisis, list(dict.fromkeys([str(exc), *bloqueos])), advertencias,
            )
            raise HTTPException(
                status_code=409,
                detail={
                    "mensaje": "El análisis documental detectó bloqueos determinísticos.",
                    "numero_detectado": analisis.liquidacion,
                    "bloqueos": analisis.bloqueos_deterministicos,
                    "advertencias": analisis.advertencias_deterministicas,
                },
            ) from exc
        if advertencia_razon_social and advertencia_razon_social not in analisis.advertencias:
            analisis.advertencias.append(advertencia_razon_social)
        bloqueos, advertencias = contrataciones_service.diagnosticar_analisis_op(
            expediente_id, documento_id, analisis
        )
        _aplicar_bloqueos_deterministicos(analisis, bloqueos, advertencias)
        if isinstance(documento_registrado := documento_service.obtener(expediente_id, documento_id), DocumentoRead):
            analisis.documento_registrado = documento_registrado
    historial_service.registrar(
        expediente_id,
        "OP_ANALIZADA_IA",
        usuario=actor.nombre if actor else "sistema",
        detalle=f"Documento {documento_id} | Modo {analisis.modo}",
        documento_op_id=documento_id,
    )
    numero_identificado = getattr(getattr(analisis, "documento_registrado", None), "numero_op", None)
    if documento_previo and not documento_previo.numero_op and numero_identificado:
        historial_service.registrar(
            expediente_id,
            "OP_IDENTIFICACION_REGULARIZADA",
            usuario=actor.nombre if actor else "sistema",
            detalle=f"Documento {documento_id} | número identificado: {numero_identificado}",
        )
    return analisis


@router.post(
    "/{expediente_id}/documentos/{documento_id}/asociacion-contractual",
    response_model=AnalisisOPRead,
)
def regularizar_asociacion_contractual_op(
    expediente_id: str,
    documento_id: str,
    data: AsociacionContractualCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    _verificar_expediente_mutable(expediente_id)
    documento = documento_service.obtener(expediente_id, documento_id)
    if getattr(documento, "estado_op", None) == "INVALIDADA":
        raise HTTPException(status_code=409, detail="La Liquidación de Pago está invalidada.")
    analisis = _analizar_documento_op_o_error(expediente_id, documento_id)
    try:
        advertencia = contrataciones_service.asociar_op_historica(
            expediente_id, documento_id, data.contratacion_id, analisis, actor,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="No se encontró la Liquidación de Pago o el expediente.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if advertencia and advertencia not in analisis.advertencias:
        analisis.advertencias.append(advertencia)
    historial_service.registrar(
        expediente_id,
        "OP_ASOCIACION_CONTRACTUAL_REGULARIZADA",
        usuario=actor.nombre,
        detalle=f"Documento {documento_id} | Contratación {data.contratacion_id}",
        entidad_tipo="DOCUMENTO", entidad_id=documento_id,
        documento_op_id=documento_id,
    )
    return analisis


@router.post(
    "/{expediente_id}/documentos/{documento_id}/identificacion-op",
    response_model=DocumentoRead,
)
def regularizar_identificacion_op(
    expediente_id: str,
    documento_id: str,
    data: IdentificacionOPCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    obtener_expediente(expediente_id)
    try:
        documento = contrataciones_service.regularizar_identificacion_op(
            expediente_id, documento_id, data, actor,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="No se encontró la Liquidación de Pago o el expediente.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    historial_service.registrar(
        expediente_id,
        "OP_IDENTIFICACION_REGULARIZADA",
        usuario=actor.nombre,
        detalle=f"Documento {documento_id} | número transcripto y verificado desde el original: {data.numero_op}",
    )
    return documento


@router.get(
    "/{expediente_id}/documentos/{documento_id}/analisis-op",
    response_model=AnalisisOPRead,
)
def obtener_analisis_documento_op(
    expediente_id: str,
    documento_id: str,
):
    obtener_expediente(expediente_id)
    analisis = _analizar_documento_op_o_error(
        expediente_id,
        documento_id,
        reconstruir=True,
    )
    bloqueos, advertencias = contrataciones_service.diagnosticar_analisis_op(
        expediente_id, documento_id, analisis
    )
    _aplicar_bloqueos_deterministicos(analisis, bloqueos, advertencias)
    return analisis


def _controlar_proveedor_op_o_error(
    expediente_id: str,
    documento_id: str,
    *,
    reconstruir: bool = False,
) -> ControlProveedorOPRead:
    try:
        if reconstruir:
            return control_proveedor_op_service.consultar(
                expediente_id,
                documento_id,
            )
        return control_proveedor_op_service.ejecutar(
            expediente_id,
            documento_id,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except DocumentoOPNoEncontradoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoOPExpedienteInconsistenteError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except DocumentoNoEsOPError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ArchivoOPNoDisponibleError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ArchivoOPNoAnalizableError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ConfiguracionUCVigenteNoEncontradaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ConfiguracionUCHistoricaNoEncontradaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (ConfiguracionUCNoAsociadaError, ContextoUCOPError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


def _registrar_control_proveedor_op_o_error(
    expediente_id: str,
    documento_id: str,
) -> ControlProveedorOPRegistroRead:
    try:
        return registrar_control_proveedor_op_service.ejecutar(
            expediente_id,
            documento_id,
        )
    except SeleccionControlObsoletaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except DocumentoOPNoEncontradoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoOPExpedienteInconsistenteError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except DocumentoNoEsOPError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ArchivoOPNoDisponibleError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ArchivoOPNoAnalizableError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ConfiguracionUCVigenteNoEncontradaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ConfiguracionUCHistoricaNoEncontradaError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (ConfiguracionUCNoAsociadaError, ContextoUCOPError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post(
    (
        "/{expediente_id}/documentos/{documento_id}"
        "/control-proveedor"
    ),
    response_model=ControlProveedorOPRegistroRead,
)
def ejecutar_control_proveedor_op(
    expediente_id: str,
    documento_id: str,
    response: Response,
):
    resultado = _registrar_control_proveedor_op_o_error(
        expediente_id,
        documento_id,
    )
    response.status_code = (
        201 if resultado.id_control is not None else 200
    )
    return resultado


@router.get(
    (
        "/{expediente_id}/documentos/{documento_id}"
        "/control-proveedor"
    ),
    response_model=ControlProveedorOPRead,
)
def consultar_control_proveedor_op(
    expediente_id: str,
    documento_id: str,
):
    return _controlar_proveedor_op_o_error(
        expediente_id,
        documento_id,
        reconstruir=True,
    )


@router.get(
    (
        "/{expediente_id}/documentos/{documento_id}"
        "/habilitacion-proveedor"
    ),
    response_model=HabilitacionProveedorOPRead,
)
def consultar_habilitacion_proveedor_op(
    expediente_id: str,
    documento_id: str,
):
    try:
        return evaluar_habilitacion_proveedor_op_service.evaluar(
            expediente_id,
            documento_id,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except DocumentoOPNoEncontradoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoOPExpedienteInconsistenteError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except DocumentoNoEsOPError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/{expediente_id}/checklist-fisico", response_model=ChecklistFisicoRead | None)
def obtener_checklist_fisico(expediente_id: str):
    obtener_expediente(expediente_id)
    return checklist_fisico_service.obtener(expediente_id)


@router.post("/{expediente_id}/checklist-fisico", response_model=ChecklistFisicoRead)
def guardar_checklist_fisico(expediente_id: str, data: ChecklistFisicoCreate):
    obtener_expediente(expediente_id)
    checklist = checklist_fisico_service.guardar(expediente_id, data)
    return checklist


@router.get("/{expediente_id}/validacion", response_model=ValidacionExpedienteRead)
def validar_controles_expediente(expediente_id: str):
    obtener_expediente(expediente_id)
    return validacion_service.validar(expediente_id)


@router.get(
    "/{expediente_id}/validacion-administrativa",
    response_model=ValidacionAdministrativaRead | None,
)
def obtener_validacion_administrativa(expediente_id: str):
    obtener_expediente(expediente_id)
    return validacion_service.obtener_vigente(expediente_id)


@router.post("/{expediente_id}/validar", response_model=ExpedienteRead)
def validar_expediente(expediente_id: str):
    _verificar_expediente_mutable(expediente_id)
    resultado = validacion_service.validar(expediente_id)

    if resultado.errores:
        historial_service.registrar(expediente_id, "VALIDACION_BLOQUEADA", detalle=" | ".join(resultado.errores))
        raise HTTPException(
            status_code=409,
            detail={"mensaje": "No se puede validar el expediente. Existen errores críticos.", "errores": resultado.errores},
        )

    if resultado.advertencias:
        historial_service.registrar(expediente_id, "VALIDACION_REQUIERE_OBSERVACIONES", detalle=" | ".join(resultado.advertencias))
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": "El expediente tiene observaciones. Para continuar use Validar con observaciones.",
                "advertencias": resultado.advertencias,
            },
        )

    expediente = validacion_service.registrar(
        validacion_calculada=resultado,
        resultado="VALIDADA",
        usuario=_usuario_autenticado_legible(),
    )
    historial_service.registrar(expediente_id, "EXPEDIENTE_VALIDADO")
    return expediente


@router.post("/{expediente_id}/validar-con-observaciones", response_model=ExpedienteRead)
def validar_expediente_con_observaciones(expediente_id: str, data: ValidacionObservadaCreate):
    _verificar_expediente_mutable(expediente_id)
    resultado = validacion_service.validar(expediente_id)

    if resultado.errores:
        historial_service.registrar(expediente_id, "VALIDACION_OBSERVADA_BLOQUEADA", detalle=" | ".join(resultado.errores))
        raise HTTPException(
            status_code=409,
            detail={"mensaje": "No se puede validar ni siquiera con observaciones. Existen errores críticos.", "errores": resultado.errores},
        )

    if len(data.motivo.strip()) < 10:
        raise HTTPException(
            status_code=422,
            detail={"mensaje": "Debe ingresar un motivo administrativo suficiente para validar con observaciones."},
        )

    detalle = f"Motivo: {data.motivo.strip()}"
    if resultado.advertencias:
        detalle += " | Observaciones: " + " | ".join(resultado.advertencias)

    expediente = validacion_service.registrar(
        validacion_calculada=resultado,
        resultado="VALIDADA_CON_OBSERVACIONES",
        usuario=_usuario_autenticado_legible(),
        motivo_observacion=data.motivo,
    )
    historial_service.registrar(
        expediente_id,
        "EXPEDIENTE_VALIDADO_CON_OBSERVACIONES",
        usuario=_usuario_autenticado_legible(),
        detalle=detalle,
    )
    return expediente


def _traducir_error_borrador(exc: Exception) -> HTTPException:
    if isinstance(exc, (ConflictoBorradorDisposicionError, ExpedienteTerminalError)):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, BorradorDisposicionLegacyDeshabilitadoError):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, BorradorDisposicionNoHabilitadoError):
        return HTTPException(
            status_code=409,
            detail={
                "estado": exc.estado.value,
                "mensaje": exc.mensaje,
                "proxima_accion": exc.proxima_accion,
                "documento_op_id": exc.documento_op_id,
            },
        )
    if isinstance(exc, BorradorDisposicionObsoletoError):
        return HTTPException(
            status_code=409,
            detail={
                "mensaje": exc.mensaje,
                "documento_op_id": exc.documento_op_id,
            },
        )
    if isinstance(exc, DisposicionOPNoEncontradaError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, DisposicionOPAmbiguaError):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, DisposicionExpedienteAmbiguoError):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, DocumentoOPNoEncontradoError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, DocumentoOPExpedienteInconsistenteError):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, DocumentoNoEsOPError):
        return HTTPException(status_code=422, detail=str(exc))
    return HTTPException(status_code=422, detail=str(exc))


def _texto_borrador(borrador: DisposicionRead) -> str:
    return (
        f"DISPOSICIÓN Nº {borrador.numero_disposicion or '____/____'}\n\n"
        f"VISTO:\n{borrador.visto}\n\n"
        f"CONSIDERANDO:\n{borrador.considerando}\n\n"
        f"{borrador.dispone}\n\n"
        "OBSERVACIONES IA\n"
        + "\n".join(f"- {obs}" for obs in borrador.observaciones_ia)
    )


@router.post(
    "/{expediente_id}/disposicion/borrador",
    response_model=DisposicionRead,
    deprecated=True,
)
def generar_borrador_disposicion(expediente_id: str, regenerar: bool = False):
    expediente = obtener_expediente(expediente_id)
    if expediente.estado != EstadoExpediente.VALIDADO:
        raise HTTPException(
            status_code=409,
            detail={
                "mensaje": "Para generar el borrador de disposición, el expediente debe estar validado o validado con observaciones.",
                "errores": ["El expediente debe estar VALIDADO."],
            },
        )
    try:
        return disposicion_service.generar_borrador_legacy(
            expediente_id, regenerar=regenerar
        )
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc


@router.get(
    "/{expediente_id}/disposicion/borrador",
    response_model=DisposicionRead,
    deprecated=True,
)
def obtener_borrador_disposicion(expediente_id: str):
    obtener_expediente(expediente_id)
    try:
        return disposicion_service.obtener(expediente_id)
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc


@router.put(
    "/{expediente_id}/disposicion/borrador",
    response_model=DisposicionRead,
    deprecated=True,
)
def actualizar_borrador_disposicion(expediente_id: str, data: DisposicionUpdate):
    obtener_expediente(expediente_id)
    try:
        return disposicion_service.actualizar_borrador_legacy(
            expediente_id, data
        )
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc







@router.get("/{expediente_id}/disposicion/borrador/docx", deprecated=True)
def descargar_borrador_disposicion_docx(expediente_id: str):
    obtener_expediente(expediente_id)
    try:
        ruta = disposicion_docx_service.generar_docx(expediente_id)
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc
    return FileResponse(
        path=ruta,
        filename=ruta.name,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


@router.get("/{expediente_id}/disposicion/borrador/texto", deprecated=True)
def exportar_borrador_disposicion_texto(expediente_id: str):
    obtener_expediente(expediente_id)
    try:
        borrador = disposicion_service.obtener(expediente_id)
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc
    contenido = _texto_borrador(borrador)
    return PlainTextResponse(contenido, media_type="text/plain; charset=utf-8")


@router.post(
    "/{expediente_id}/documentos/{documento_id}/disposicion/borrador",
    response_model=DisposicionRead,
)
def generar_borrador_disposicion_documento(
    expediente_id: str, documento_id: str, regenerar: bool = False,
    version: int | None = None, confirmar_reemplazo: bool = False,
):
    obtener_expediente(expediente_id)
    try:
        opciones = {}
        if version is not None:
            opciones["version"] = version
        if confirmar_reemplazo:
            opciones["confirmar_reemplazo"] = True
        return disposicion_service.generar_borrador(expediente_id, documento_id, regenerar=regenerar, **opciones)
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc


@router.get(
    "/{expediente_id}/documentos/{documento_id}/disposicion/borrador",
    response_model=DisposicionRead,
)
def obtener_borrador_disposicion_documento(
    expediente_id: str, documento_id: str
):
    obtener_expediente(expediente_id)
    try:
        borrador = disposicion_service.consultar_borrador(
            expediente_id, documento_id
        )
        if borrador is None:
            raise HTTPException(
                status_code=404,
                detail="Todavía no se generó un borrador para esta Liquidación de Pago.",
            )
        return borrador
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise
        raise _traducir_error_borrador(exc) from exc


@router.put(
    "/{expediente_id}/documentos/{documento_id}/disposicion/borrador",
    response_model=DisposicionRead,
)
def actualizar_borrador_disposicion_documento(
    expediente_id: str, documento_id: str, data: DisposicionUpdate
):
    obtener_expediente(expediente_id)
    try:
        return disposicion_service.actualizar_borrador(
            expediente_id, documento_id, data
        )
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc


@router.get(
    "/{expediente_id}/documentos/{documento_id}/disposicion/borrador/docx"
)
def descargar_borrador_disposicion_documento_docx(
    expediente_id: str, documento_id: str
):
    obtener_expediente(expediente_id)
    try:
        ruta = disposicion_docx_service.generar_docx(
            expediente_id, documento_id
        )
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc
    return FileResponse(
        path=ruta,
        filename=ruta.name,
        media_type=(
            "application/vnd.openxmlformats-officedocument."
            "wordprocessingml.document"
        ),
    )


@router.get(
    "/{expediente_id}/documentos/{documento_id}/disposicion/borrador/texto"
)
def exportar_borrador_disposicion_documento_texto(
    expediente_id: str, documento_id: str
):
    obtener_expediente(expediente_id)
    try:
        borrador = disposicion_service.obtener_borrador(
            expediente_id, documento_id
        )
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc
    return PlainTextResponse(
        _texto_borrador(borrador),
        media_type="text/plain; charset=utf-8",
    )


@router.get("/{expediente_id}/documentos/{documento_id}/disposicion/borrador/vista-previa")
def vista_previa_disposicion_documento(expediente_id: str, documento_id: str, numero: str = ""):
    expediente = obtener_expediente(expediente_id)
    try:
        borrador = disposicion_service.consultar_borrador(expediente_id, documento_id)
        if borrador is None:
            raise HTTPException(status_code=404, detail="Todavía no se generó un borrador para esta Liquidación de Pago.")
        if borrador.estado == "EMITIDO":
            raise ConflictoBorradorDisposicionError("La Liquidación de Pago ya tiene una disposición emitida.")
        if borrador.obsoleto:
            raise BorradorDisposicionObsoletoError(documento_id)
        texto = disposicion_docx_service.vista_previa_definitiva(
            borrador, expediente,
            normalizar_numero_disposicion(numero) or borrador.numero_disposicion or "____/____",
        )
    except HTTPException:
        raise
    except ComprobantesWordInconsistentesError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise _traducir_error_borrador(exc) from exc
    return {
        "texto": texto,
        "version": borrador.version,
        "visto": borrador.visto,
        "considerando": borrador.considerando,
        "dispone": borrador.dispone,
    }


@router.post(
    "/{expediente_id}/generar-disposicion",
    response_model=ExpedienteRead,
    deprecated=True,
)
def generar_disposicion(expediente_id: str):
    try:
        disposicion = emision_disposicion_service.emitir(expediente_id)
    except ExpedienteNoEncontradoAlEmitirError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except (
        DisposicionYaRegistradaError,
        EstadoExpedienteIncompatibleError,
    ) as exc:
        historial_service.registrar(
            expediente_id,
            "GENERACION_DISPOSICION_BLOQUEADA",
            detalle=str(exc),
        )
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except EmisionDisposicionError as exc:
        historial_service.registrar(
            expediente_id,
            "GENERACION_DISPOSICION_BLOQUEADA",
            detalle=str(exc),
        )
        if exc.habilitacion is None:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        raise HTTPException(
            status_code=409,
            detail={
                "habilitada": False,
                "motivos": [
                    {
                        "codigo": motivo.codigo,
                        "descripcion": motivo.descripcion,
                    }
                    for motivo in exc.habilitacion.motivos
                ],
            },
        ) from exc
    historial_service.registrar(expediente_id, "DISPOSICION_GENERADA")
    return disposicion


@router.post(
    "/{expediente_id}/documentos/{documento_id}/disposicion",
    response_model=DisposicionEmitidaRead,
    status_code=201,
)
def emitir_disposicion_documento(
    expediente_id: str,
    documento_id: str,
    data: DisposicionEmitirCreate,
):
    try:
        opciones = (
            {"texto_confirmado": data.texto_confirmado} if data.texto_confirmado is not None else {}
        )
        if data.version_borrador is not None:
            opciones["version_borrador"] = data.version_borrador
        resultado = emision_disposicion_service.emitir(
            expediente_id,
            documento_id,
            data.numero_disposicion,
            **opciones,
        )
    except ExpedienteNoEncontradoAlEmitirError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoOPNoEncontradoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except DocumentoNoEsOPError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (
        DocumentoOPExpedienteInconsistenteError,
        DisposicionYaRegistradaError,
        EstadoExpedienteIncompatibleError,
        ContextoEmisionObsoletoError,
        BorradorDisposicionObsoletoError,
        DisposicionOPNoEncontradaError,
        ConflictoBorradorDisposicionError,
        EmisionDisposicionError,
        EmisionProveedorOPNoHabilitadoError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    historial_service.registrar(
        expediente_id,
        "DISPOSICION_GENERADA",
        entidad_tipo="DISPOSICION",
        entidad_id=getattr(resultado, "id_disposicion", None),
        documento_op_id=documento_id,
        detalle=(
            f"Documento OP: {documento_id} | "
            f"Disposición: {resultado.numero_disposicion}"
        ),
    )
    return resultado


@router.get("/{expediente_id}/documentos/{documento_id}/disposicion/habilitacion")
def consultar_habilitacion_emision(expediente_id: str, documento_id: str):
    try:
        habilitacion, contexto = evaluador_habilitacion_disposicion.evaluar_para_emision_documento(
            expediente_id, documento_id,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado.") from exc
    return {
        "habilitada": habilitacion.habilitada,
        "motivos": habilitacion.motivos,
        "ejercicio_imputacion_documental": getattr(contexto.analisis_op, "ejercicio_imputacion", None),
    }


@router.get(
    "/{expediente_id}/documentos/{documento_id}/disposicion",
    response_model=DisposicionEmitidaRead,
)
def obtener_disposicion_emitida_documento(
    expediente_id: str,
    documento_id: str,
):
    try:
        return consulta_disposicion_service.obtener_por_documento_op(
            expediente_id, documento_id
        )
    except DisposicionEmitidaNoEncontradaError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{expediente_id}/disposiciones", response_model=list[DisposicionEmitidaRead])
def listar_disposiciones_emitidas(expediente_id: str):
    obtener_expediente(expediente_id)
    return consulta_disposicion_service.listar_por_expediente(expediente_id)


@router.get(
    "/{expediente_id}/disposicion",
    response_model=DisposicionEmitidaRead,
    deprecated=True,
)
def obtener_disposicion_emitida(expediente_id: str):
    try:
        return consulta_disposicion_service.obtener_por_expediente(
            expediente_id
        )
    except DisposicionEmitidaNoEncontradaError as exc:
        raise HTTPException(
            status_code=404,
            detail="Disposición emitida no encontrada",
        ) from exc


@router.post(
    "/{expediente_id}/registrar-firma",
    response_model=ExpedienteRead,
    deprecated=True,
)
def registrar_firma(
    expediente_id: str,
    data: RegistroFirmaCreate,
):
    try:
        resultado = registro_firma_service.registrar(
            expediente_id,
            data.fecha_firma,
        )
        historial_service.registrar(
            expediente_id, "DISPOSICION_FORMALIZADA_LEGACY",
            fecha_administrativa=data.fecha_firma,
            entidad_tipo="EXPEDIENTE", entidad_id=expediente_id,
        )
        return resultado
    except ExpedienteNoEncontradoAlRegistrarFirmaError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except (
        EstadoExpedienteIncompatibleParaFirmaError,
        FirmaYaRegistradaError,
        DisposicionEmitidaNoEncontradaAlFirmarError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (
        FechaFirmaFuturaError,
        FechaFirmaAnteriorAEmisionError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post(
    "/{expediente_id}/registrar-archivo",
    response_model=ExpedienteRead,
    deprecated=True,
)
def registrar_archivo(
    expediente_id: str,
    data: RegistroArchivoCreate,
):
    try:
        resultado = registro_archivo_service.registrar(
            expediente_id,
            data.fecha_archivo,
        )
        historial_service.registrar(
            expediente_id, "EXPEDIENTE_ARCHIVADO",
            fecha_administrativa=data.fecha_archivo,
            entidad_tipo="EXPEDIENTE", entidad_id=expediente_id,
        )
        return resultado
    except ExpedienteNoEncontradoAlRegistrarArchivoError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except (
        EstadoExpedienteIncompatibleParaArchivoError,
        ArchivoYaRegistradoError,
        FirmaAusenteOInconsistenteAlArchivarError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (
        FechaArchivoFuturaError,
        FechaArchivoAnteriorAFirmaError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post(
    "/{expediente_id}/archivo",
    response_model=ExpedienteRead,
)
def archivar_expediente_finalizado(
    expediente_id: str,
    data: RegistroArchivoCreate,
):
    try:
        resultado = registro_archivo_service.registrar_finalizado(
            expediente_id,
            data.fecha_archivo,
        )
        historial_service.registrar(
            expediente_id, "EXPEDIENTE_ARCHIVADO",
            fecha_administrativa=data.fecha_archivo,
            entidad_tipo="EXPEDIENTE", entidad_id=expediente_id,
        )
        return resultado
    except ExpedienteNoEncontradoAlRegistrarArchivoError as exc:
        raise HTTPException(
            status_code=404,
            detail="Expediente no encontrado",
        ) from exc
    except (
        EstadoExpedienteIncompatibleParaArchivoError,
        ArchivoYaRegistradoError,
        CierreIrregularAlArchivarError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (
        FechaArchivoFuturaError,
        FechaArchivoAnteriorAFinalizacionError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/{expediente_id}/historial", response_model=list[HistorialRead])
def listar_historial(expediente_id: str):
    obtener_expediente(expediente_id)
    return historial_service.listar_por_expediente(expediente_id)


@router.get(
    "/{expediente_id}/timeline",
    response_model=list[EventoTimelineExpedienteRead],
)
def listar_timeline_expediente(expediente_id: str):
    obtener_expediente(expediente_id)
    return timeline_expediente_service.obtener(expediente_id)
