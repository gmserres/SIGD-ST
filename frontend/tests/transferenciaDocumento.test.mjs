import assert from 'node:assert/strict';
import test from 'node:test';
import { transferirArchivoProtegido, nombreDeDescarga } from '../src/api/transferenciaDocumento.mjs';

function navegadorDePrueba({ bloqueado = false } = {}) {
  const eventos = [];
  const enlace = { click() { eventos.push(['descarga', this.download, this.href]); }, remove() {} };
  const ventana = {
    opener: {},
    document: { body: {} },
    location: { replace(url) { eventos.push(['vista', url]); } },
    closed: false,
    close() { this.closed = true; },
  };
  const navegador = {
    open: () => bloqueado ? null : ventana,
    document: { createElement: () => enlace, body: { appendChild() {} } },
    URL: {
      createObjectURL: () => 'blob:local/archivo',
      revokeObjectURL: (url) => eventos.push(['revocada', url]),
    },
    setInterval(fn) { this.comprobarCierre = fn; return 12; },
    clearInterval(id) { eventos.push(['intervalo cancelado', id]); },
    setTimeout(fn) { this.finalizarDescarga = fn; },
  };
  return { navegador, ventana, eventos };
}

const pdf = () => new Response('%PDF-1.4', {
  headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': "attachment; filename*=UTF-8''Orden%20de%20Pago%20%C3%B1.pdf",
  },
});

test('vista previa mantiene el Blob disponible hasta que se cierre el visor', async () => {
  const { navegador, ventana, eventos } = navegadorDePrueba();
  await transferirArchivoProtegido({ navegador, solicitar: async () => pdf(), modo: 'vista', nombre: 'op.pdf' });
  assert.equal(ventana.opener, null);
  assert.deepEqual(eventos, [['vista', 'blob:local/archivo']]);
  navegador.comprobarCierre();
  assert.equal(eventos.length, 1);
  ventana.close();
  navegador.comprobarCierre();
  assert.deepEqual(eventos.slice(1), [['intervalo cancelado', 12], ['revocada', 'blob:local/archivo']]);
});

test('descarga conserva el nombre original y difiere la liberación del Blob', async () => {
  const { navegador, eventos } = navegadorDePrueba();
  await transferirArchivoProtegido({ navegador, solicitar: async () => pdf(), modo: 'descarga', nombre: 'op.pdf' });
  assert.deepEqual(eventos, [['descarga', 'Orden de Pago ñ.pdf', 'blob:local/archivo']]);
  navegador.finalizarDescarga();
  assert.deepEqual(eventos.at(-1), ['revocada', 'blob:local/archivo']);
  assert.equal(nombreDeDescarga('attachment; filename="Orden de Pago.pdf"', 'op.pdf'), 'Orden de Pago.pdf');
  assert.equal(nombreDeDescarga(null, 'nombre original.pdf'), 'nombre original.pdf');
});

test('la descarga Word usa el nombre administrativo y rechaza respuestas sin nombre o de otro tipo', async () => {
  const { navegador, eventos } = navegadorDePrueba();
  const tipoEsperado = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const opciones = { navegador, modo: 'descarga', nombre: 'alternativo.docx', tipoEsperado, exigirNombreServidor: true };
  await assert.rejects(transferirArchivoProtegido({ ...opciones, solicitar: async () => pdf() }), /documento Word válido/);
  await assert.rejects(transferirArchivoProtegido({
    ...opciones, solicitar: async () => new Response('DOCX', { headers: { 'Content-Type': tipoEsperado } }),
  }), /no informó el nombre/);
  assert.deepEqual(eventos, []);
  await transferirArchivoProtegido({
    ...opciones, solicitar: async () => new Response('DOCX', { headers: {
      'Content-Type': tipoEsperado, 'Content-Disposition': 'attachment; filename="DISPOSICION_FC_148-2026.docx"',
    } }),
  });
  assert.deepEqual(eventos, [['descarga', 'DISPOSICION_FC_148-2026.docx', 'blob:local/archivo']]);
});

for (const [status, detail, patron] of [
  [401, 'La sesión es inválida o expiró.', /expiró/],
  [403, 'Permiso insuficiente.', /permisos/],
  [404, 'Documento no encontrado.', /no encontrado/],
]) {
  test(`HTTP ${status} cierra la ventana provisional y no inicia una descarga`, async () => {
    const { navegador, ventana, eventos } = navegadorDePrueba();
    const solicitar = async () => Response.json({ detail }, { status });
    await assert.rejects(transferirArchivoProtegido({ navegador, solicitar, modo: 'vista', nombre: 'op.pdf' }), patron);
    await assert.rejects(transferirArchivoProtegido({ navegador, solicitar, modo: 'descarga', nombre: 'op.pdf' }), patron);
    assert.equal(ventana.closed, true);
    assert.deepEqual(eventos, []);
  });
}

test('el bloqueo de ventanas emergentes informa la alternativa sin pedir el archivo', async () => {
  const { navegador } = navegadorDePrueba({ bloqueado: true });
  await assert.rejects(transferirArchivoProtegido({
    navegador, solicitar: () => assert.fail('No debe hacer la solicitud'), modo: 'vista', nombre: 'op.pdf',
  }), /ventanas emergentes o descargá/);
});

test('cerrar la ventana durante la petición no deja una URL temporal', async () => {
  const { navegador, ventana, eventos } = navegadorDePrueba();
  await transferirArchivoProtegido({
    navegador, solicitar: async () => { ventana.close(); return pdf(); }, modo: 'vista', nombre: 'op.pdf',
  });
  assert.deepEqual(eventos, []);
});
