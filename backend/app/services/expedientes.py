from datetime import datetime
from dataclasses import replace

from app.domain.estados import EstadoExpediente
from app.domain.expediente import Expediente
from app.repositories.expediente_repository import ExpedienteRepository
from app.schemas.expediente import ExpedienteCreate, ExpedienteRead, ExpedienteUpdate


class EscrituraNumeroDisposicionLegacyDeshabilitadaError(ValueError):
    def __init__(self) -> None:
        super().__init__(
            "El número global de Disposición del Expediente es un dato "
            "legacy de solo lectura."
        )


class ConfiguracionUCExpedienteYaAsociadaError(ValueError):
    def __init__(
        self,
        expediente_id: str,
        configuracion_uc_id_existente: str,
        configuracion_uc_id_solicitada: str,
    ) -> None:
        self.expediente_id = expediente_id
        self.configuracion_uc_id_existente = configuracion_uc_id_existente
        self.configuracion_uc_id_solicitada = configuracion_uc_id_solicitada
        super().__init__(
            f"El expediente {expediente_id} ya está asociado a la "
            f"Configuración UC {configuracion_uc_id_existente} y no "
            f"puede reemplazarse por {configuracion_uc_id_solicitada}."
        )


class ExpedienteService:
    def __init__(self, repository: ExpedienteRepository) -> None:
        self._repository = repository

    def crear(self, data: ExpedienteCreate, usuario_id: str | None = None) -> ExpedienteRead:
        if data.numero_disposicion is not None:
            raise EscrituraNumeroDisposicionLegacyDeshabilitadaError()
        expediente = Expediente(
            id=self._repository.siguiente_id(),
            numero_interno=data.numero_interno,
            ejercicio=data.ejercicio,
            numero_gdeba=data.numero_gdeba,
            solicitud_intervencion_id=data.solicitud_intervencion_id,
            decision_administrativa_id=data.decision_administrativa_id,
            configuracion_uc_id=data.configuracion_uc_id,
            id_suna=data.id_suna,
            tipo_tramite=data.tipo_tramite,
            estado=EstadoExpediente.BORRADOR,
            establecimiento=data.establecimiento,
            establecimiento_ids=tuple(dict.fromkeys(data.establecimiento_ids)),
            objeto=data.objeto,
            numero_disposicion=data.numero_disposicion,
            creado=datetime.now(),
        )
        if data.contrataciones:
            crear_contrataciones = getattr(self._repository, "crear_contrataciones", None)
            if crear_contrataciones is None or usuario_id is None:
                raise ValueError("No está habilitada la creación atómica de contratos para este repositorio.")
            expediente = crear_contrataciones(expediente, data.contrataciones, usuario_id) or expediente
        else:
            expediente = self._repository.guardar(expediente) or expediente
        return self._a_read(expediente)

    def listar(self) -> list[ExpedienteRead]:
        return [self._a_read(expediente) for expediente in self._repository.listar()]

    def obtener(self, expediente_id: str) -> ExpedienteRead:
        expediente = self._repository.obtener_por_id(expediente_id)
        if expediente is None:
            raise KeyError(expediente_id)
        return self._a_read(expediente)

    def actualizar(self, expediente_id: str, data: ExpedienteUpdate) -> ExpedienteRead:
        expediente = self._obtener_dominio(expediente_id)
        cambios = data.model_dump(exclude_unset=True)
        if expediente.establecimiento_ids and cambios.get("establecimiento", expediente.establecimiento) != expediente.establecimiento:
            raise ValueError("La identificación histórica de los establecimientos vinculados no se puede reemplazar.")
        if "numero_disposicion" in cambios:
            numero = cambios.pop("numero_disposicion")
            if numero != expediente.numero_disposicion:
                raise EscrituraNumeroDisposicionLegacyDeshabilitadaError()
        actualizado = replace(expediente, **cambios)
        self._repository.guardar(actualizado)
        return self._a_read(actualizado)

    def cambiar_estado(self, expediente_id: str, estado: EstadoExpediente) -> ExpedienteRead:
        expediente = self._obtener_dominio(expediente_id)
        actualizado = replace(expediente, estado=estado)
        self._repository.guardar(actualizado)
        return self._a_read(actualizado)

    def asociar_configuracion_uc(
        self,
        expediente_id: str,
        configuracion_uc_id: str,
    ) -> ExpedienteRead:
        expediente = self._obtener_dominio(expediente_id)

        if expediente.configuracion_uc_id == configuracion_uc_id:
            return self._a_read(expediente)

        if expediente.configuracion_uc_id is not None:
            raise ConfiguracionUCExpedienteYaAsociadaError(
                expediente_id=expediente_id,
                configuracion_uc_id_existente=expediente.configuracion_uc_id,
                configuracion_uc_id_solicitada=configuracion_uc_id,
            )

        actualizado = replace(
            expediente,
            configuracion_uc_id=configuracion_uc_id,
        )
        self._repository.guardar(actualizado)
        return self._a_read(actualizado)

    def _obtener_dominio(self, expediente_id: str) -> Expediente:
        expediente = self._repository.obtener_por_id(expediente_id)
        if expediente is None:
            raise KeyError(expediente_id)
        return expediente

    @staticmethod
    def _a_read(expediente: Expediente) -> ExpedienteRead:
        return ExpedienteRead(**expediente.__dict__)
