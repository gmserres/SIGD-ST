import { useEffect, useState, type ReactNode } from 'react';
import { obtenerEconomiaExpediente, type EconomiaExpediente } from '../../api/contrataciones';
import { formatearMonedaARS } from '../../utils/moneda.mjs';
import { EconomicIndicators, Notice } from '../ui';

export function ExpedienteEconomia({ expedienteId, revision, aplica, etapas, children }: {
  expedienteId: string; revision: number; aplica: boolean; etapas: ReactNode; children: ReactNode;
}) {
  const [resultado, setResultado] = useState<{
    id: string; revision: number; economia?: EconomiaExpediente; error?: string;
  }>();
  useEffect(() => {
    if (!aplica) return;
    let vigente = true;
    void obtenerEconomiaExpediente(expedienteId, revision).then(
      (economia) => { if (vigente) setResultado({ id: expedienteId, revision, economia }); },
      (error: unknown) => {
        if (vigente) setResultado({ id: expedienteId, revision, error: error instanceof Error ? error.message : 'Error de consulta.' });
      },
    );
    return () => { vigente = false; };
  }, [aplica, expedienteId, revision]);

  const actual = resultado?.id === expedienteId && resultado.revision === revision ? resultado : undefined;
  const economia = aplica ? actual?.economia : undefined;
  const porcentaje = Number(economia?.importe_contratado)
    ? Number(economia?.importe_op_validas) * 100 / Number(economia?.importe_contratado)
    : null;
  const importe = (valor: string | number | null | undefined, corresponde = true) => {
    if (!aplica || !corresponde) return 'No aplica';
    if (actual?.error) return 'No disponible';
    if (!economia) return 'Consultando…';
    return valor == null ? 'Sin informar' : formatearMonedaARS(valor);
  };

  return <>
    <EconomicIndicators items={[
      { id: 'contratado', label: 'Total contratado vigente', value: importe(economia?.importe_contratado, economia?.tiene_contrataciones_registradas) },
      { id: 'incorporadas', label: 'Liquidaciones válidas incorporadas', value: importe(economia?.importe_op_validas) },
      { id: 'formalizadas', label: 'Liquidaciones formalizadas', value: importe(economia?.importe_op_formalizadas) },
      { id: 'saldo', label: 'Saldo contractual pendiente', value: importe(economia?.saldo_pendiente, economia?.tiene_contrataciones_registradas) },
    ]} />
    <div className="e32-execution">
      <div>
        <strong>Ejecución económica</strong>
        {porcentaje === null ? <span> · {aplica ? '—' : 'No aplica'}</span> : <>
          <span> · {porcentaje.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%</span>
          <progress aria-label="Ejecución económica" value={Math.min(100, Math.max(0, porcentaje))} max={100} />
        </>}
      </div>
      {etapas}
    </div>
    {children}
    {actual?.error && <Notice tone="danger" title="No se pudo consultar la ejecución económica">{actual.error}</Notice>}
    {economia && !economia.tiene_contrataciones_registradas && <Notice tone="warning" title="Regularización contractual pendiente">
      No hay contratos registrados. El importe contratado no se infiere de las Liquidaciones de Pago.
    </Notice>}
  </>;
}
