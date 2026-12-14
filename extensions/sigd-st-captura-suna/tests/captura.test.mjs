import assert from 'node:assert/strict';
import test from 'node:test';
import { capturarSolicitud } from '../captura.mjs';

const ficha = { id: 10, url: 'https://suna.abc.gob.ar/novedades/4821/ficticia', active: true, status: 'complete' };

function simular(falla) {
  const pasos = [];
  const api = {
    tabs: { get: async () => ficha, getZoom: async () => 1.25 },
    debugger: {
      async attach() { pasos.push('attach'); },
      async detach() { pasos.push('detach'); },
      async sendCommand(_, comando, opciones) {
        if (comando === 'Page.getLayoutMetrics') return { cssContentSize: { width: 800, height: 1800 } };
        if (comando === 'Runtime.evaluate' && opciones.returnByValue) {
          return { result: { value: { x: 20, y: 40, width: 800, height: 1800 } } };
        }
        if (comando === 'Runtime.evaluate') { pasos.push('ocultar'); return { result: { objectId: 'barra' } }; }
        if (comando === 'Runtime.callFunctionOn') { pasos.push('restaurar'); return {}; }
        assert.equal(comando, 'Page.captureScreenshot');
        pasos.push(opciones);
        if (falla) throw new Error('Falló la captura');
        return { data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB' };
      },
    },
    downloads: { async download(opciones) { pasos.push(opciones); return 70; } },
  };
  return { api, pasos };
}

test('captura la superficie completa y descarga el PNG después de desconectar', async () => {
  const { api, pasos } = simular(false);
  assert.equal(await capturarSolicitud(api, ficha), 70);
  assert.deepEqual(pasos, [
    'attach', 'ocultar',
    { format: 'png', fromSurface: true, captureBeyondViewport: true, clip: { x: 25, y: 50, width: 1000, height: 2250, scale: 1 } },
    'restaurar', 'detach',
    { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB', filename: 'SUNA_4821.png', conflictAction: 'uniquify', saveAs: false },
  ]);
});

test('desconecta sin descargar si falla CDP', async () => {
  const { api, pasos } = simular(true);
  await assert.rejects(capturarSolicitud(api, ficha), /Falló la captura/);
  assert.equal(pasos.at(-1), 'detach');
  assert.deepEqual(pasos.slice(-2), ['restaurar', 'detach']);
  assert.equal(pasos.length, 5);
});

test('rechaza destinos ajenos y descarta el PNG si cambió la ficha', async () => {
  const { api, pasos } = simular(false);
  await assert.rejects(capturarSolicitud(api, { ...ficha, url: 'https://example.invalid/novedades/4821/ficticia' }));
  assert.deepEqual(pasos, []);
  api.tabs.get = async () => ({ ...ficha, url: 'https://suna.abc.gob.ar/novedades/4822/ficticia' });
  await assert.rejects(capturarSolicitud(api, ficha), /La ficha cambió/);
  assert.equal(pasos.at(-1), 'detach');
});
