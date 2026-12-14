import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { capturarSolicitud } from '../captura.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.SUNA_PLAYWRIGHT_MODULE || 'playwright');
const navegador = await chromium.launch({ executablePath: process.env.SUNA_BROWSER_PATH, headless: true });
try {
  const contexto = await navegador.newContext({ viewport: { width: 800, height: 600 } });
  const pagina = await contexto.newPage();
  const ficha = 'https://suna.abc.gob.ar/novedades/4821/ficticia';
  await pagina.route('**/*', (ruta) => ruta.request().url() === ficha
    ? ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: `<body style="margin:0;height:1900px">
        <header style="position:absolute;top:40px;left:100px;width:600px;height:70px;background:#d4e5f6"><h1 style="margin:0">Encabezado institucional</h1></header>
        <main style="position:absolute;top:120px;left:100px;width:600px">
          <h2 class="text-warning"><i class="material-icons">school</i>&nbsp;Establecimiento 0033IS0194</h2>
          <div class="box" style="width:612px">
            <select id="GrupoServicioDescripcion"><option>Grupo</option></select>
            <select id="SubGrupoServicioDescripcion"><option>Subgrupo</option></select>
            <select id="NivelAreaATR"><option>Área</option></select>
          </div>
          <fieldset><legend>Asignar recurso para ejecución</legend></fieldset>
          <fieldset style="position:absolute;top:290px;width:100%;box-sizing:border-box;margin:0;height:50px;background:#00805c"><legend>Motivos para desestimar</legend></fieldset>
          <table class="tablaObservaciones" style="position:absolute;top:900px;width:100%;background:#173552"><tr><th>Comentario</th></tr><tr><td>Última fila</td></tr></table>
        </main>
        <footer style="position:absolute;top:1850px;width:100%;height:50px;background:red">Pie institucional excluido</footer>
        <div id="acciones" class="menuAcciones" style="position:fixed;bottom:145px;width:100%;height:45px;background:red;transition:opacity 5s">
          <a href="#" class="btn" onclick="document.body.dataset.accion='si'">Acción ficticia</a>
          <a href="#" style="visibility:visible">Enlace adicional</a>
        </div></body>` })
    : ruta.abort());
  await pagina.goto(ficha);
  let sesion;
  let desconectado = false;
  let descarga;
  let falla = false;
  let capturas = 0;
  const barra = pagina.locator('#acciones');
  const estiloOriginal = await barra.getAttribute('style');
  const enlace = barra.getByText('Enlace adicional');
  const estiloEnlace = await enlace.getAttribute('style');
  const api = {
    tabs: { getZoom: async () => 1, get: async () => ({ url: pagina.url(), status: 'complete' }) },
    debugger: {
      async attach() { sesion = await contexto.newCDPSession(pagina); },
      async sendCommand(_, metodo, parametros) {
        if (metodo === 'Page.captureScreenshot') {
          capturas++;
          assert.equal(parametros.clip.x, 100);
          assert.equal(parametros.clip.y, 40);
          assert.equal(await barra.evaluate((el) => getComputedStyle(el).opacity), '0');
          assert.equal(await enlace.evaluate((el) => getComputedStyle(el).visibility), 'visible');
          if (falla) throw new Error('Captura fallida en prueba');
        }
        return sesion.send(metodo, parametros);
      },
      async detach() { await sesion.detach(); desconectado = true; },
    },
    downloads: { async download(opciones) { assert(desconectado); descarga = opciones; return 1; } },
  };
  const tab = { id: 1, url: ficha, active: true, status: 'complete' };
  assert.match(await pagina.locator('h2.text-warning').innerText(), /^school\s*Establecimiento/);
  await capturarSolicitud(api, tab);
  assert.equal(descarga.filename, 'SUNA_4821.png');
  const png = Buffer.from(descarga.url.split(',')[1], 'base64');
  const finTabla = await pagina.locator('table').evaluate((tabla) => tabla.getBoundingClientRect().bottom + scrollY);
  assert.equal(png.readUInt32BE(16), 620);
  assert.equal(png.readUInt32BE(20), Math.ceil(finTabla) - 40);
  const pixel = await pagina.evaluate(async (data) => {
    const imagen = new Image();
    imagen.src = data;
    await imagen.decode();
    const canvas = new OffscreenCanvas(imagen.width, imagen.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imagen, 0, 0);
    return [[...ctx.getImageData(500, 35, 1, 1).data],
      [...ctx.getImageData(500, 395, 1, 1).data], [...ctx.getImageData(500, imagen.height - 3, 1, 1).data]];
  }, descarga.url);
  assert.deepEqual(pixel, [[212, 229, 246, 255], [0, 128, 92, 255], [23, 53, 82, 255]]);
  assert.equal(await barra.getAttribute('style'), estiloOriginal);
  assert.equal(await enlace.getAttribute('style'), estiloEnlace);
  falla = true;
  desconectado = false;
  descarga = undefined;
  await assert.rejects(capturarSolicitud(api, tab), /Captura fallida en prueba/);
  assert.equal(await barra.getAttribute('style'), estiloOriginal);
  assert.equal(await enlace.getAttribute('style'), estiloEnlace);
  assert.equal(await pagina.locator('body').getAttribute('data-accion'), null);
  assert.equal(desconectado, true);
  assert.equal(descarga, undefined);
  falla = false;
  await pagina.evaluate(() => {
    const fila = document.querySelector('table').insertRow();
    fila.insertCell().textContent = 'Comentario adicional';
    scrollTo(0, 250);
  });
  await capturarSolicitud(api, tab);
  const pngLargo = Buffer.from(descarga.url.split(',')[1], 'base64');
  assert(pngLargo.readUInt32BE(20) > png.readUInt32BE(20));
  assert.equal(await pagina.evaluate(() => scrollY), 250);
  assert.equal(await barra.getAttribute('style'), estiloOriginal);
  assert.equal(contexto.pages().length, 1);
  await pagina.locator('.box').evaluate((el) => { el.style.width = '696px'; });
  await capturarSolicitud(api, tab);
  assert.equal(Buffer.from(descarga.url.split(',')[1], 'base64').readUInt32BE(16), 700);
  const capturasPrevias = capturas;
  await pagina.locator('h2.text-warning').evaluate((el) => el.remove());
  descarga = undefined;
  desconectado = false;
  await assert.rejects(capturarSolicitud(api, tab), /No se encontró el área documental completa/);
  assert.equal(capturas, capturasPrevias);
  assert.equal(descarga, undefined);
  assert.equal(desconectado, true);
  assert.equal(await barra.getAttribute('style'), estiloOriginal);
  assert.equal(await enlace.getAttribute('style'), estiloEnlace);
  console.log('Chrome: encabezado y última fila incluidos, sin márgenes laterales ni pie institucional. Barra restaurada en éxito y error.');
} finally {
  await navegador.close();
}
