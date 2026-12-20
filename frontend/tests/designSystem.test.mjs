import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { accionesOP } from '../src/api/validacionAdministrativa.mjs';

function loadTypeScript(path, overrides = {}) {
  const url = new URL(path, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  const requireModule = createRequire(url);
  new Function('require', 'exports', outputText)((name) => overrides[name] ?? requireModule(name), exports);
  return exports;
}

const ui = loadTypeScript('../src/components/ui/index.tsx');
const { UserMenu } = loadTypeScript('../src/components/ui/UserMenu.tsx', { './index': ui });
const validacionVista = loadTypeScript('../src/utils/validacionVista.ts');
const identidadOP = loadTypeScript('../src/utils/identidadOP.ts');
const { filtrarDisposiciones, esOPCandidata, estadoDisposicion } = loadTypeScript('../src/utils/disposicionesVista.ts', { './identidadOP': identidadOP });

test('la búsqueda de disposiciones reconoce formatos equivalentes de la liquidación', () => {
  const fila = { id: 'DOC-1', op: '2026-62', estado: 'EMITIDA' };
  assert.deepEqual(filtrarDisposiciones([fila], '62/2026', ''), [fila]);
  assert.deepEqual(filtrarDisposiciones([fila], '2026-00062', ''), [fila]);
  assert.deepEqual(filtrarDisposiciones([fila], '2027-62', ''), []);
});
const { ModalDisposicion } = loadTypeScript('../src/components/disposiciones/ModalDisposicion.tsx', { '../ui': ui });
const { TextoDisposicion } = loadTypeScript('../src/components/disposiciones/TextoDisposicion.tsx');
const { etiquetaFondoInterviniente } = loadTypeScript('../src/utils/fondos.ts');
const { ValidacionExpediente, ChecklistFisicoModal, checklistFisicoVacio } = loadTypeScript(
  '../src/components/expedientes/ValidacionExpediente.tsx', {
    '../ui': ui, '../../utils/validacionVista': validacionVista,
    '../../utils/fechas': loadTypeScript('../src/utils/fechas.ts'),
  },
);
const { formatearCUIT } = loadTypeScript('../src/utils/cuit.ts');
const { organizarPestanas, destinoProximaAccion } = loadTypeScript('../src/utils/navegacionExpediente.ts');
const { filtrarContrataciones, permiteGestionContractual, nombreResponsableContrato } = loadTypeScript('../src/utils/contratacionesVista.ts');
const { estadoDocumento, filtrarDocumentos, importeOPComputable, puedeIncorporarDocumentos,
  seleccionarContratoOP, destinoDisposicionOP, destinoDocumento, recordarDocumentoVisitado,
  ausenciaDatoOP, incorporacionOPHabilitada } = loadTypeScript('../src/utils/documentosExpediente.ts');
const element = React.createElement;
const render = (component, props, ...children) => renderToStaticMarkup(element(component, props, ...children));
const historial = loadTypeScript('../src/utils/historial.ts');
const fechas = loadTypeScript('../src/utils/fechas.ts');
const { HistorialActuaciones } = loadTypeScript('../src/components/ui/HistorialActuaciones.tsx', {
  './index': ui,
  '../../utils/historial': historial,
  '../../utils/cuit': { formatearCUIT },
  '../../utils/fechas': loadTypeScript('../src/utils/fechas.ts'),
});

test('B21-I01 presenta la hora argentina del historial de proveedores con segundos y ciclo de 24 horas', () => {
  const { formatearFechaHoraArgentina } = fechas;
  const opciones = { segundos: true };
  assert.equal(formatearFechaHoraArgentina('2026-12-17T21:30:44.413229Z', true, opciones), '17/12/2026, 18:30:44');
  assert.equal(formatearFechaHoraArgentina('2026-12-18T02:05:01Z', true, opciones), '17/12/2026, 23:05:01');
  assert.equal(formatearFechaHoraArgentina('2026-12-17T21:30:44Z', true), '17/12/2026, 18:30');
});

function actuacion(indice, cambios = {}) {
  return {
    tipo: 'ACTUACION_ADMINISTRATIVA', titulo: 'Actuación administrativa',
    fecha_hora: '2026-12-07T12:00:00-03:00', usuario: 'Lucía Gómez', descripcion: null,
    entidad_origen: 'HISTORIAL', entidad_origen_id: String(indice), documento_op_id: null,
    metadatos: {}, ...cambios,
  };
}

test('Historial invierte los instantes sin perder los empates causales, actos diarios ni registros repetidos', () => {
  const eventos = [
    actuacion(1, { titulo: 'Decisión vinculada' }),
    actuacion(2, { titulo: 'Creación del expediente' }),
    actuacion(3, { fecha_hora: '2026-12-07T13:00:00-03:00' }),
    actuacion(4, { fecha_hora: '2026-12-07T00:00:00', metadatos: { precision_fecha: 'DIA' } }),
    actuacion(5, { fecha_hora: '2026-12-08T01:00:00Z' }),
    actuacion(5, { fecha_hora: '2026-12-08T01:00:00Z' }),
  ];
  const filas = Object.freeze(eventos.map((evento) => ({ evento, referencias: [] })));
  const ids = (recientes) => historial.seleccionarActuaciones(filas, historial.filtrosVacios, recientes).map(({ indice }) => indice);
  assert.deepEqual(ids(true), [4, 5, 2, 0, 1, 3]);
  assert.deepEqual(ids(false), [0, 1, 2, 3, 4, 5]);
});

test('Historial combina búsqueda sin acentos, referencias, tipo y período argentino inclusivo sobre 85 actuaciones', () => {
  const filas = Array.from({ length: 85 }, (_, indice) => ({ evento: actuacion(indice), referencias: [] }));
  filas[84] = {
    evento: actuacion(84, { tipo: 'OP_INVALIDADA', fecha_hora: '2026-12-08T01:00:00Z' }),
    referencias: [{ tipo: 'documento', etiqueta: 'OP 990010/2026', busqueda: 'Proveedor Eléctrico' }],
  };
  const filtros = { consulta: 'gomez electrico 990010/2026', tipo: 'OP_INVALIDADA', desde: '2026-12-07', hasta: '2026-12-07' };
  assert.deepEqual(historial.seleccionarActuaciones(filas, filtros, true).map(({ indice }) => indice), [84]);
  assert.equal(historial.seleccionarActuaciones(filas, { ...filtros, hasta: '2026-12-06' }, true).length, 0);
  assert.equal(historial.seleccionarActuaciones(filas, historial.filtrosVacios, true).length, 85);
});

test('Historial muestra fecha sin hora, actor ausente y un detalle accesible por actuación', () => {
  const eventos = [actuacion(1, { usuario: null, metadatos: { precision_fecha: 'DIA' } }), actuacion(1)];
  const vista = render(HistorialActuaciones, { titulo: 'Historial', eventos, referenciasDe: () => [] });
  assert.match(vista, /2 de 2 actuaciones/);
  assert.match(vista, /07\/12\/2026<\/time><small[^>]+>Sin hora registrada/);
  assert.match(vista, /No registrado/);
  assert.match(vista, /aria-sort="descending"/);
  const controles = [...vista.matchAll(/aria-controls="([^"]+)" aria-expanded="false"/g)].map((coincidencia) => coincidencia[1]);
  assert.equal(new Set(controles).size, 2);
  for (const id of controles) assert.ok(vista.includes(`id="${id}" hidden=""`));
});

test('la vista Word muestra el detalle económico como tabla sin inventar encabezados', () => {
  const texto = '| | |\n| --- | ---: |\n| **Monto Neto a Pagar** | **$ 900,00** |';
  const markup = render(TextoDisposicion, { texto });
  assert.match(markup, /aria-label="Detalle económico"/);
  assert.doesNotMatch(markup, /<thead>/);
  assert.match(markup, /<strong>\$ 900,00<\/strong>/);
});

test('el texto de la disposición presenta negritas, párrafos, saltos y las tablas originales', () => {
  const texto = '**VISTO**\nEl expediente.\r\n\r\n| Factura | Importe |\n| --- | ---: |\n| 0001-12 | $ 1.200,00 |\n\n'
    + '| Concepto | Detalle |\n| --- | ---: |\n| Retención | $ 10,00 |\n| **Neto** | **$ 1.190,00** |\n\nFin.';
  const markup = render(TextoDisposicion, { texto });
  assert.match(markup, /<p><strong>VISTO<\/strong>\nEl expediente\.<\/p>/);
  assert.equal(markup.match(/<table>/g)?.length, 2);
  assert.match(markup, /<th scope="col" style="text-align:right">Importe<\/th>/);
  assert.match(markup, /<strong>Neto<\/strong>/);
  assert.match(markup, /<p>Fin\.<\/p>/);
});

test('el Markdown de consulta no ejecuta HTML, imágenes ni enlaces suministrados en el texto', () => {
  const texto = '<img src=x onerror=alert(1)>\n[enlace](javascript:alert(1))\n\n| Columna | Otra |\n| --- | --- |\n| **<script>alert(1)</script>** | A\\|B |';
  const markup = render(TextoDisposicion, { texto });
  assert.match(markup, /&lt;img/);
  assert.match(markup, /<strong>&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/strong>/);
  assert.match(markup, /<td style="text-align:left">A\|B<\/td>/);
  assert.doesNotMatch(markup, /<(img|script|a)\b/);
});

test('la etiqueta de fondo traduce la clave sin cambiar valores desconocidos', () => {
  assert.equal(etiquetaFondoInterviniente('FONDO_COMPENSADOR'), 'Fondo Compensador');
  assert.equal(etiquetaFondoInterviniente('CUFP'), 'CUFP');
  assert.equal(etiquetaFondoInterviniente('Fondo histórico'), 'Fondo histórico');
});

test('el encabezado archivado mantiene modo consulta y la navegación de detalle admite volver al origen', () => {
  const app = fuente('main.tsx');
  assert.match(app, /expedienteArchivado[^\n]*'Modo consulta'/);
  assert.match(app, /!expedienteArchivado && accionPrincipal\.etiqueta !== 'Consultar historial'/);
  assert.match(app, /abrirDetalleRelacionado\('op', doc.id, doc.id\)/);
  assert.match(app, /abrirDetalleRelacionado\('disposicion', fila.id, doc.id\)/);
  assert.match(app, /if \(volverAlDetalleDeOrigen\(\)\) return/);
});

const controlesCompletos = [
  { control: 'Expediente interno', estado: 'OK' },
  { control: 'Validación CAE', estado: 'OK' },
  { control: 'Control no aplicable', estado: 'NO_APLICA' },
];

test('distingue los cuatro estados sin convertir un checklist completo en validación vigente', () => {
  const calcular = (props) => validacionVista.estadoValidacionVista({
    expediente: 'BORRADOR', consulta: 'PENDIENTE', controles: controlesCompletos,
    historicoRegistrado: false, terminal: false, ...props,
  });
  assert.equal(calcular(), 'COMPLETO_SIN_VALIDAR');
  assert.equal(calcular({ controles: [{ control: 'Facturas', estado: 'ADVERTENCIA' }] }), 'CONTROLES_PENDIENTES');
  assert.equal(calcular({ consulta: 'VIGENTE', controles: [{ control: 'CAE', estado: 'ADVERTENCIA' }] }), 'VIGENTE');
  assert.equal(calcular({ expediente: 'PENDIENTE_REVALIDACION' }), 'REVALIDAR');
  assert.equal(calcular({ consulta: 'ERROR' }), 'ERROR');
  assert.deepEqual(validacionVista.progresoControles(controlesCompletos), { completos: 2, total: 2, completo: true });
  assert.equal(calcular({ controles: [] }), 'CONTROLES_PENDIENTES');
});

test('la consulta histórica presenta responsable y fecha y excluye acciones editables', () => {
  const markup = render(ValidacionExpediente, {
    estado: 'HISTORICA', terminal: true, controles: controlesCompletos, consultaControles: 'LISTA',
    registro: { fecha: '2026-12-05T18:15:00Z', usuario: 'Responsable de prueba' },
    acciones: element('button', null, 'Guardar checklist'), onConsultar() {},
  });
  assert.match(markup, /Consulta de solo lectura/);
  assert.match(markup, /05\/12\/2026, 15:15/);
  assert.match(markup, /Responsable de prueba/);
  assert.doesNotMatch(markup, /Guardar checklist|type="checkbox"/);
  assert.match(markup, /<progress aria-label="Controles administrativos completos" value="2" max="2"/);
});

test('el checklist físico conserva sus cinco etiquetas clickeables y su operación de guardado', () => {
  const markup = render(ChecklistFisicoModal, { open: true, datos: { ...checklistFisicoVacio, cae: true },
    onChange() {}, onCerrar() {}, onGuardar() {}, guardando: false });
  assert.equal([...markup.matchAll(/<label[^>]*><input[^>]*type="checkbox"[^>]*\/><span>[^<]+<\/span><\/label>/g)].length, 5);
  assert.match(markup, /<input[^>]*type="checkbox"[^>]*checked=""[^>]*\/><span>CAE verificado<\/span>/);
  assert.match(markup, /type="submit"[^>]*>Guardar checklist/);
});

test('el motivo de invalidación se asocia al registro de validación correspondiente', () => {
  const registro = { tipo: 'VALIDACION_ADMINISTRATIVA', fecha_hora: '2026-12-05T14:00:00Z', entidad_origen: 'VALIDACION_ADMINISTRATIVA', entidad_origen_id: '2' };
  const invalidacion = { tipo: 'VALIDACION_ADMINISTRATIVA_INVALIDADA', fecha_hora: '2026-12-06T15:00:00Z', entidad_origen: 'VALIDACION_ADMINISTRATIVA', entidad_origen_id: '2', descripcion: 'Incorporación de OP' };
  assert.equal(validacionVista.evidenciaValidacion([registro, invalidacion]).invalidacion?.descripcion, 'Incorporación de OP');
  assert.equal(validacionVista.evidenciaValidacion([registro, { ...invalidacion, entidad_origen_id: '1' }]).invalidacion, undefined);
});

test('las OP sin disposición se distinguen de borradores, emitidas y formalizadas al buscar y filtrar', () => {
  const filas = [
    { id: '1', op: '990009/2026', proveedor: 'Álvarez', estado: 'PENDIENTE', bloqueo: 'Revalidación requerida' },
    { id: '2', op: '990010/2026', proveedor: 'Álvarez', estado: 'BORRADOR' },
    { id: '3', numero: '300/2026', op: '990011/2026', proveedor: 'Azul', estado: 'EMITIDA' },
    { id: '4', numero: '301/2026', op: '990012/2026', proveedor: 'Verde', estado: 'FORMALIZADA' },
  ];
  assert.deepEqual(filtrarDisposiciones(filas, 'alvarez', 'BORRADOR'), [filas[1]]);
  assert.deepEqual(filtrarDisposiciones(filas, '990009', ''), [filas[0]]);
  assert.deepEqual(filtrarDisposiciones(filas, '301/', 'FORMALIZADA'), [filas[3]]);
  assert.deepEqual(filtrarDisposiciones(filas, '', 'BLOQUEADA'), [filas[0]]);
  assert.equal(estadoDisposicion({ fecha_formalizacion: '2026-12-01' }), 'FORMALIZADA');
  assert.equal(estadoDisposicion({ estado_formalizacion: 'PENDIENTE' }), 'EMITIDA');
});

test('una OP invalidada o sin número no se lista como candidata para una nueva disposición', () => {
  assert.equal(esOPCandidata({ estado_op: 'INVALIDADA', numero_op: '990012/2026' }), false);
  assert.equal(esOPCandidata({ estado_op: 'VIGENTE', numero_op: null }), false);
  assert.equal(esOPCandidata({ estado_op: 'VIGENTE', numero_op: '990012/2026' }), true);
});

test('el modal de disposición mantiene tres paneles diferenciados y un cierre accesible', () => {
  const markup = render(ModalDisposicion, { titulo: 'Disposición de prueba', open: true, onCerrar() {},
    general: 'Datos', texto: 'Texto guardado', formalizacion: 'Constancia' });
  assert.match(markup, /aria-label="Detalle de la disposición"/);
  assert.match(markup, /data-modal-initial-focus[^>]*>Cerrar/);
  for (const tab of ['General', 'Texto de la disposición', 'Formalización']) assert.ok(markup.includes(`>${tab}</button>`));
});

test('rediseñar el editor conserva las operaciones separadas y la edición histórica bloqueada', () => {
  const editor = fuente('components/disposiciones/DisposicionOPCard.tsx');
  assert.match(editor, /const borradorEditable = !soloLectura && responsable && estadoOP === 'VIGENTE'/);
  assert.match(editor, /const puedeEmitirTexto = borradorEditable && acciones.emitir && !cambiosPendientes/);
  for (const funcion of ['generarBorradorDisposicionOP', 'guardarBorradorDisposicionOP', 'emitirDisposicionOP', 'formalizarDisposicion']) {
    assert.match(editor, new RegExp(`await ${funcion}\\(`));
  }
});

test('las variantes de botón se comparten y deshabilitar conserva la semántica nativa', () => {
  for (const variant of ['primary', 'secondary', 'neutral', 'critical']) {
    assert.match(render(ui.Button, { variant }, 'Acción'), new RegExp(`ds-button--${variant}`));
  }
  assert.match(render(ui.Button, { variant: 'critical', disabled: true }, 'Invalidar'), /disabled=""/);
});

test('el menú muestra identificación abreviada, nombre completo y rol con panel cerrado inicialmente', () => {
  const markup = render(UserMenu, { name: 'María Elena Gómez', role: 'SECRETARIO_TECNICO', onLogout() {} });
  assert.match(markup, /aria-expanded="false"/);
  assert.match(markup, /María G\./);
  assert.match(markup, /class="ds-user-panel" hidden=""><strong>María Elena Gómez<\/strong><p>SECRETARIO TECNICO<\/p>/);
  assert.match(markup, /Cerrar sesión/);
});

test('encabezado, indicadores y etapas muestran datos y estado textual', () => {
  assert.match(render(ui.SectionHeader, { title: 'Expediente', actions: 'Consultar' }), /<h2>Expediente<\/h2>.*Consultar/);
  assert.match(render(ui.EconomicIndicators, { items: [{ id: 'saldo', label: 'Saldo', value: '$ 5.240,10' }] }),
    /<dt>Saldo<\/dt><dd>\$ 5\.240,10<\/dd>/);
  assert.match(render(ui.Stages, { items: [{ id: 'archivo', label: 'Archivo', status: 'En curso' }] }),
    /aria-current="step".*En curso/);
});

test('pestañas enlazan cada control con su panel y mantienen el contenido inactivo', () => {
  const markup = render(ui.Tabs, { label: 'Expediente', active: 'op', onChange() {}, items: [
    { id: 'op', label: 'Documentos', content: 'Orden de pago' },
    { id: 'h', label: 'Historial', content: 'Actuaciones' },
  ] });
  assert.match(markup, /role="tablist" aria-label="Expediente"/);
  const active = markup.match(/id="([^"]+-tab-op)" aria-controls="([^"]+-panel-op)" aria-selected="true" tabindex="0"/);
  assert.ok(active);
  assert.ok(markup.includes(`id="${active[2]}" aria-labelledby="${active[1]}" tabindex="0"`));
  assert.match(markup, /aria-selected="false" tabindex="-1"/);
  assert.match(markup, /hidden="" tabindex="0">Actuaciones/);
});

test('tabla compacta mantiene una región enfocable y un título semántico', () => {
  assert.match(render(ui.CompactTable, { caption: 'Órdenes de pago' }),
    /role="region" aria-label="Órdenes de pago" tabindex="0".*<caption>Órdenes de pago<\/caption>/);
});

test('bloqueo explícito, botón seguro por defecto y modal etiquetado', () => {
  assert.match(render(ui.Notice, { title: 'Emisión bloqueada', tone: 'danger' }, 'Revalidar expediente'),
    /role="alert".*Emisión bloqueada.*Revalidar expediente/);
  assert.match(render(ui.Button, { disabled: true }, 'Guardar'), /disabled="" type="button"/);
  const dialog = render(ui.Modal, { title: 'Editar datos', open: false, onRequestClose() {} });
  assert.match(dialog, /<dialog[^>]+aria-labelledby="([^"]+)"><h2 id="\1">Editar datos/);
});

test('campo asocia ayuda y error y la casilla lleva una etiqueta contigua', () => {
  assert.match(render(ui.Field, { label: 'Número', help: 'Número interno', error: 'Obligatorio',
    children: (props) => element('input', props) }),
  /<label for="([^"]+)">Número<\/label><input id="\1" aria-describedby="\1-help \1-error" aria-invalid="true"/);
  assert.match(render(ui.Checkbox, { disabled: true }, 'Confirmar'), /<label[^>]*><input[^>]*type="checkbox"[^>]*\/><span>Confirmar<\/span>/);
});

test('CUIT conserva ceros, separadores existentes y datos históricos no canónicos', () => {
  assert.equal(formatearCUIT(' 30718078063 '), '30-71807806-3');
  assert.equal(formatearCUIT('01000000002'), '01-00000000-2');
  assert.equal(formatearCUIT('30-71807806-3'), '30-71807806-3');
  assert.equal(formatearCUIT('dato histórico'), 'dato histórico');
  assert.equal(formatearCUIT(null), '—');
});

test('el expediente presenta seis pestañas en orden y solo inicia el contenido seleccionado', () => {
  const items = organizarPestanas({
    workflow: 'Resumen administrativo', contrataciones: 'Tabla contractual', documentos: 'Archivos adjuntos',
    validacion: 'Controles administrativos', disposicion: 'Borradores', historial: 'Actuaciones',
  });
  assert.deepEqual(items.map(({ label }) => label), [
    'Resumen', 'Contrataciones', 'Documentos', 'Validación', 'Disposiciones', 'Historial',
  ]);
  const markup = render(ui.Tabs, { active: 'documentos', label: 'Detalle del expediente', items, defer: true, onChange() {} });
  assert.match(markup, /aria-selected="true" tabindex="0">Documentos/);
  assert.match(markup, /Archivos adjuntos/);
  assert.doesNotMatch(markup, /Resumen administrativo|Borradores|Actuaciones/);
});

test('las acciones pendientes abren el panel y el documento que corresponde', () => {
  for (const [codigo, tab, bloque, seccionDisposicion] of [
    ['COMPLETAR_PREPARACION', 'validacion', 'expediente-preparacion'],
    ['REVALIDAR_EXPEDIENTE', 'validacion', 'expediente-validacion'],
    ['VINCULAR_OP_CONTRATACION', 'documentos', 'documento-OP-1'],
    ['SELECCIONAR_PROVEEDOR', 'contrataciones', 'expediente-proveedor'],
    ['PREPARAR_DISPOSICION', 'disposicion', 'disposicion-OP-1', 'texto'],
    ['REGISTRAR_FORMALIZACION', 'disposicion', 'disposicion-OP-1', 'formalizacion'],
    ['REGISTRAR_FIRMA_LEGACY', 'disposicion', 'expediente-actuacion-legacy'],
    ['CERRAR_EXPEDIENTE', 'workflow', 'expediente-finalizacion'],
    ['ARCHIVAR_EXPEDIENTE', 'workflow', 'expediente-finalizacion'],
    ['CONSULTAR_HISTORIAL', 'historial', 'expediente-historial'],
  ]) {
    assert.deepEqual(destinoProximaAccion(codigo, 'OP-1'), { tab, bloque, ...(seccionDisposicion ? { seccionDisposicion } : {}) });
  }
  assert.deepEqual(destinoProximaAccion('INCORPORAR_OP'), { tab: 'documentos', bloque: 'expediente-documentos' });
  assert.deepEqual(destinoProximaAccion('ARCHIVAR_EXPEDIENTE', null, true), { tab: 'disposicion', bloque: 'expediente-actuacion-legacy' });
});

test('etapas completas tienen icono y texto y los contadores forman parte del nombre accesible', () => {
  const stages = render(ui.Stages, { items: [{ id: 'op', label: 'Orden de Pago', status: 'Completa' }] });
  assert.match(stages, /ds-stage-complete.*<svg[^>]*aria-hidden="true".*Completa/);
  const items = organizarPestanas(Object.fromEntries(
    ['workflow', 'contrataciones', 'documentos', 'validacion', 'disposicion', 'historial'].map((id) => [id, id]),
  ), { documentos: 3, disposicion: 0 });
  const markup = render(ui.Tabs, { label: 'Expediente', items, active: 'workflow', onChange() {} });
  assert.match(markup, /aria-label="Documentos \(3\)".*ds-tab-count">3/);
  assert.match(markup, /aria-label="Disposiciones \(0\)"/);
  assert.doesNotMatch(markup, /aria-label="Resumen \(/);
});

test('la búsqueda contractual combina proveedor, CUIT u objeto con el estado', () => {
  const sanitaria = { proveedor_razon_social: 'Servicios Álvarez', proveedor_cuit: '30718078063', objeto: 'Instalación sanitaria', estado: 'VIGENTE' };
  const electrica = { proveedor_razon_social: 'Servicios Álvarez', proveedor_cuit: '30-71807806-3', objeto: 'Instalación eléctrica', estado: 'ANULADA' };
  const contratos = [sanitaria, electrica];
  assert.deepEqual(filtrarContrataciones(contratos, ' ALVAREZ ', ''), contratos);
  assert.deepEqual(filtrarContrataciones(contratos, '30-71807806-3', 'ANULADA'), [electrica]);
  assert.deepEqual(filtrarContrataciones(contratos, 'instalacion electrica', 'VIGENTE'), []);
  assert.deepEqual(filtrarContrataciones(contratos, 'SANITARIA', ''), [sanitaria]);
});

test('cerrado, archivado y desistido impiden el alta y las operaciones dentro del modal', () => {
  for (const estado of ['CERRADO', 'ARCHIVADO', 'DESISTIDO']) {
    assert.equal(permiteGestionContractual(estado, true), false);
    assert.equal(permiteGestionContractual(estado, true, 'VIGENTE'), false);
  }
  assert.equal(permiteGestionContractual('BORRADOR', false), false);
  assert.equal(permiteGestionContractual('BORRADOR', true), true);
  assert.equal(permiteGestionContractual('BORRADOR', true, 'VIGENTE'), true);
  assert.equal(permiteGestionContractual('BORRADOR', true, 'ANULADA'), false);
});

function fuente(path) {
  return readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
}

const opDocumento = { id: 'DOC-1', tipo: 'OP', nombre_archivo: 'Instalación sanitaria.pdf', numero_op: '990014/2026',
  estado_op: 'VIGENTE', contratacion_id: 'CON-1', importe_bruto_op: '1200000' };

test('la ausencia de bruto o número histórico no se representa como un análisis pendiente', () => {
  assert.equal(ausenciaDatoOP({ ...opDocumento, estado_op: 'INVALIDADA' }, false), 'No registrado');
  assert.equal(ausenciaDatoOP(opDocumento, true), 'No registrado');
  assert.equal(ausenciaDatoOP(opDocumento, false), 'Pendiente de análisis');
  assert.equal(ausenciaDatoOP({ ...opDocumento, tipo: 'FACTURA' }, false), 'No aplica');
});

test('el responsable se obtiene únicamente del alta estructurada con el mismo actor o de la sesión coincidente', () => {
  const contrato = { id: 'CON-1', usuario_responsable: 'US-1' };
  const sesion = { id: 'US-2', nombre: 'Usuario de sesión' };
  const alta = { entidad_origen: 'CONTRATACION', entidad_origen_id: contrato.id,
    usuario: 'Usuario registrado', metadatos: { accion: 'CONTRATACION_CREADA', usuario_id: 'US-1' } };
  assert.equal(nombreResponsableContrato(contrato, [alta], sesion), 'Usuario registrado');
  assert.equal(nombreResponsableContrato(contrato, [{ ...alta, entidad_origen_id: 'CON-2' }], sesion), null);
  assert.equal(nombreResponsableContrato(contrato, [{ ...alta, metadatos: { ...alta.metadatos, usuario_id: 'US-3' } }], sesion), null);
  assert.equal(nombreResponsableContrato(contrato, [], { ...sesion, id: 'US-1' }), sesion.nombre);
});

test('el formulario de incorporación exige archivo, permiso, validación y contratación elegible', () => {
  const vigente = { id: 'CON-1' };
  const ctx = { permiso: true, validacionVigente: true, enviando: false, tieneArchivo: true, vigentes: [vigente], seleccion: vigente.id };
  assert.equal(incorporacionOPHabilitada(ctx), true);
  for (const ajuste of [{ permiso: false }, { validacionVigente: false }, { enviando: true }, { tieneArchivo: false },
    { seleccion: '' }, { vigentes: [{ id: 'CON-2' }] }]) assert.equal(incorporacionOPHabilitada({ ...ctx, ...ajuste }), false);
  assert.match(fuente('main.tsx'), /open=\{incorporacion === 'op'\}[\s\S]*?ref=\{inputArchivoOP\}/);
  assert.match(fuente('main.tsx'), /open=\{incorporacion === 'documento'\}[\s\S]*?ref=\{inputArchivoDoc\}/);
});

test('combina filtros de Documentos por número, nombre, tipo y estado', () => {
  const invalida = { ...opDocumento, id: 'DOC-2', numero_op: '990015/2026', estado_op: 'INVALIDADA' };
  const factura = { id: 'DOC-3', tipo: 'FACTURA', nombre_archivo: 'Instalación factura.pdf' };
  const documentos = [opDocumento, invalida, factura];
  assert.deepEqual(filtrarDocumentos(documentos, '990015', 'OP', 'INVALIDADA'), [invalida]);
  assert.deepEqual(filtrarDocumentos(documentos, 'instalacion', 'FACTURA', 'INCORPORADO'), [factura]);
  assert.deepEqual(filtrarDocumentos(documentos, '990015', 'OP', 'VIGENTE'), []);
});

test('conserva el bruto de una OP invalidada para consulta y lo excluye del cómputo', () => {
  const invalida = { ...opDocumento, estado_op: 'INVALIDADA' };
  assert.equal(estadoDocumento(invalida), 'INVALIDADA');
  assert.equal(invalida.importe_bruto_op, '1200000');
  assert.equal(importeOPComputable(invalida), false);
  assert.equal(importeOPComputable({ ...opDocumento, numero_op: null }), false);
  assert.equal(importeOPComputable({ ...opDocumento, contratacion_id: null }), false);
  assert.equal(importeOPComputable(opDocumento), true);
});

test('incorporación depende del rol y exige una opción explícita cuando hay varias contrataciones', () => {
  const uno = { id: 'CON-1' };
  const dos = { id: 'CON-2' };
  for (const rol of ['ADMINISTRADOR', 'SECRETARIO_TECNICO', 'OPERADOR']) assert.equal(puedeIncorporarDocumentos(false, false, rol), true);
  assert.equal(puedeIncorporarDocumentos(false, false, 'CONSULTA'), false);
  assert.equal(puedeIncorporarDocumentos(true, false, 'ADMINISTRADOR'), false);
  assert.equal(puedeIncorporarDocumentos(false, true, 'ADMINISTRADOR'), false);
  assert.equal(seleccionarContratoOP([uno], ''), uno.id);
  assert.equal(seleccionarContratoOP([uno, dos], ''), '');
  assert.equal(seleccionarContratoOP([uno, dos], dos.id), dos.id);
  assert.equal(seleccionarContratoOP([uno, dos], 'INEXISTENTE'), '');
});

test('navegación documental apunta a la OP y preserva las claves de los modales visitados', () => {
  const visitados = recordarDocumentoVisitado([], opDocumento.id);
  assert.strictEqual(recordarDocumentoVisitado(visitados, opDocumento.id), visitados);
  assert.deepEqual(recordarDocumentoVisitado(visitados, 'DOC-2'), ['DOC-1', 'DOC-2']);
  assert.equal(destinoDocumento(opDocumento.id), destinoProximaAccion('CONTROLAR_PROVEEDOR', opDocumento.id).bloque);
  assert.equal(destinoDisposicionOP(opDocumento.id), destinoProximaAccion('PREPARAR_DISPOSICION', opDocumento.id).bloque);
  assert.match(fuente('main.tsx'), /documentos\.filter\(\(doc\) => documentosVisitados\.includes\(doc.id\)\)[\s\S]*?<DetalleDocumentoExpediente key=\{doc.id\}/);
  assert.match(fuente('main.tsx'), /onArchivo=\{\(modo\) => \{ void consultarArchivo\(doc, modo\); \}\}/);
});

test('la actualización de datos no reinicia la pestaña y el detalle conserva los paneles por expediente', () => {
  const app = fuente('main.tsx');
  const inicio = app.indexOf('async function refrescarDetalleActual');
  const refresco = app.slice(inicio, app.indexOf('async function crearExpediente()', inicio));
  assert.match(refresco, /await actualizarDatosDetalle\(exp\)/);
  assert.doesNotMatch(refresco, /setTabDetalle|cargarDetalle\(/);
  assert.match(app, /className="expediente-page e32-expediente" key=\{seleccionado.id\}/);
  assert.match(app, /active=\{tabDetalle\}[\s\S]*?defer items=\{organizarPestanas/);
});

test('el detalle consolida la economía general en un único bloque', () => {
  assert.equal(fuente('main.tsx').match(/<ExpedienteEconomia\b/g)?.length, 1);
  const economia = fuente('components/expedientes/ExpedienteEconomia.tsx');
  assert.equal(economia.match(/\{ id: '(contratado|incorporadas|formalizadas|saldo)'/g)?.length, 4);
  for (const nombre of ['ControlEconomicoContractual', 'CompletitudExpedienteCard']) {
    assert.doesNotMatch(fuente(`components/expedientes/${nombre}.tsx`), /Total contratado vigente/);
  }
});

test('los paneles trasladan los permisos actuales y no muestran el disparador de análisis en expedientes terminales', () => {
  const app = fuente('main.tsx');
  assert.match(app, /!expedienteTerminal && puedeOperarDocumentos && <Button variant="primary" onClick=\{analizarOP\}>/);
  assert.match(app, /const soloConsulta = expedienteTerminal \|\| !puedeOperarDocumentos \|\| invalida/);
  for (const componente of ['ControlEconomicoOPCard', 'ControlProveedorOPCard']) {
    assert.match(app, new RegExp(`<${componente}\\b[\\s\\S]*?soloLectura=\\{soloConsulta\\}`));
  }
  assert.match(app, /<DisposicionOPCard\b[\s\S]*?soloLectura=\{expedienteTerminal\}/);
  const acciones = accionesOP({
    terminal: true, estadoOP: 'VIGENTE', cuitIncompatible: false, habilitada: true,
    validacion: 'VIGENTE', emitida: true, formalizada: false, responsable: true,
  });
  assert.equal(acciones.analizar, false);
  assert.equal(acciones.invalidar, false);
  assert.equal(acciones.controlar, false);
  assert.equal(acciones.emitir, false);
  assert.equal(acciones.formalizar, false);
});
