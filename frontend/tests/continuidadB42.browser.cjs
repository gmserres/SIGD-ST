const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.B42_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const { B42_FRONTEND, B42_API, B42_CASOS, B42_CUENTA, B42_CAPTURAS } = process.env;
  const casos = JSON.parse(await fs.readFile(B42_CASOS, 'utf8'));
  const cuenta = JSON.parse(await fs.readFile(B42_CUENTA, 'utf8'));
  for (const url of [B42_FRONTEND, B42_API]) {
    assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  }
  if (B42_CAPTURAS) await fs.mkdir(B42_CAPTURAS, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.B42_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      const escrituras = [];
      await page.route('**/*', (route) => {
        const { origin, pathname } = new URL(route.request().url());
        if (![B42_FRONTEND, B42_API].includes(origin)) return route.abort();
        if (origin === B42_API && !['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) && pathname !== '/auth/login') {
          escrituras.push(pathname);
          return route.abort();
        }
        return route.continue();
      });
      const boton = (name) => page.getByRole('button', { name, exact: true });
      const tab = (name) => page.getByRole('tab', { name });
      const dialogo = page.getByRole('dialog');
      const proxima = page.getByRole('region', { name: 'Próxima acción del expediente' });
      const abrir = async (clave, accion = 'Abrir') => {
        await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('button', { name: 'Expedientes' }).click();
        const fila = page.getByRole('row').filter({ hasText: casos[clave].numero });
        await fila.getByRole('button', { name: accion, exact: true }).click();
      };
      const capturar = async (nombre) => {
        if (B42_CAPTURAS) await page.screenshot({ path: join(B42_CAPTURAS, `${nombre}-${width}x${height}.png`), animations: 'disabled' });
      };
      await page.goto(B42_FRONTEND);
      await page.getByLabel('Correo electrónico').fill(cuenta.email);
      await page.getByLabel('Contraseña').fill(cuenta.password);
      await boton('Ingresar').click();

      await abrir('emitida', 'Registrar formalización');
      await dialogo.waitFor();
      assert.equal(await dialogo.getByRole('tab', { name: 'Formalización' }).getAttribute('aria-selected'), 'true');
      await capturar('formalizacion-contextual');
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      const filtro = page.getByRole('searchbox', { name: 'Buscar disposición' });
      await filtro.fill('990082');
      await page.getByRole('button', { name: 'Ver detalle de 990082/2026' }).click();
      assert.equal(await dialogo.getByRole('tab', { name: 'General' }).getAttribute('aria-selected'), 'true');
      await dialogo.getByRole('tab', { name: 'Formalización' }).click();
      await dialogo.getByRole('button', { name: 'Ver Liquidación de Pago' }).click();
      await dialogo.getByRole('heading', { name: /Liquidación de Pago/ }).waitFor();
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await dialogo.getByRole('heading', { name: /Disposición 990082/ }).waitFor();
      assert.equal(await dialogo.getByRole('tab', { name: 'Formalización' }).getAttribute('aria-selected'), 'true');
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      assert.equal(await filtro.inputValue(), '990082');

      await abrir('borrador');
      await proxima.getByRole('button', { name: 'Preparar Disposición' }).click();
      await dialogo.getByRole('textbox', { name: 'Número de disposición', exact: true }).waitFor();
      assert.equal(await dialogo.getByRole('tab', { name: 'Texto de la disposición' }).getAttribute('aria-selected'), 'true');
      await capturar('borrador-contextual');
      await dialogo.getByRole('tab', { name: 'General' }).click();
      await dialogo.getByText('Número propuesto de disposición', { exact: true }).waitFor();
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      assert.equal(await tab('Resumen').getAttribute('aria-selected'), 'true');

      await abrir('cierre');
      const cerrar = boton('Cerrar expediente');
      await cerrar.waitFor();
      assert.equal(await cerrar.count(), 1);
      await proxima.getByRole('button', { name: 'Ir a cierre y archivo' }).click();
      await cerrar.click();
      const confirmacion = page.getByRole('checkbox', { name: /Confirmo la completitud/ });
      await confirmacion.scrollIntoViewIfNeeded();
      await capturar('confirmacion-cierre');
      await boton('Cancelar').click();

      await abrir('para_archivar');
      const archivar = boton('Archivar expediente');
      await archivar.waitFor();
      assert.equal(await archivar.count(), 1);
      await archivar.click();
      await boton('Confirmar archivo').scrollIntoViewIfNeeded();
      await capturar('confirmacion-archivo');
      await boton('Cancelar').click();

      await abrir('archivo');
      await tab(/^Historial/).click();
      await page.locator('#expediente-historial').waitFor();
      await capturar('consulta-historica');
      const headers = { Authorization: `Bearer ${await page.evaluate(() => sessionStorage.getItem('sigd_st_session_token'))}` };
      const api = (path) => page.request.get(B42_API + path, { headers });
      const [acto] = await (await api(`/expedientes/${casos.archivo.exp}/disposiciones`)).json();
      const original = await api(`/disposiciones/${acto.id_disposicion}/descargar`);
      assert.equal(original.status(), 200);
      await tab(/^Disposici/).click();
      const descarga = page.waitForEvent('download');
      await boton('Descargar Word').click();
      assert.deepEqual(await fs.readFile(await (await descarga).path()), await original.body());

      const exp = `/expedientes/${casos.borrador.exp}`;
      const documentos = await (await api(`${exp}/documentos`)).json();
      const principal = documentos.find(({ id }) => id === casos.borrador.doc);
      const doc = `${exp}/documentos/${principal.id}`;
      const adicional = { ...principal, id: 'DOC-B42-SECUNDARIO', numero_op: '2026-991199' };
      const simular = (path, fn) => page.route(B42_API + path, fn);
      await simular(`${exp}/documentos`, r => r.fulfill({ json: [...documentos, adicional] }));
      await simular(`${exp}/disposiciones`, r => r.fulfill({ json: [{ ...acto, expediente_id: casos.borrador.exp,
        documento_op_id: adicional.id, id_disposicion: 'B42-ACTO-2', numero_disposicion: '991199/2026',
        numero_op: adicional.numero_op, fecha_formalizacion: null, estado_formalizacion: 'PENDIENTE' }] }));
      const hab = await (await api(`${doc}/habilitacion-proveedor`)).json();
      const datos = await (await api(`${doc}/control-proveedor`)).json();
      await simular(`${doc}/habilitacion-proveedor`, r => r.fulfill({ json: { ...hab, estado: 'REQUIERE_NUEVO_CONTROL' } }));
      let intentos = 0, lecturas = 0;
      await simular(`${doc}/control-proveedor`, r => {
        if (r.request().method() !== 'POST') return r.fallback();
        if (++intentos === 1) return r.fulfill({ status: 409, json: { detail: 'Control rechazado en la prueba' } });
        return r.fulfill({ json: { ...datos, estado: 'COINCIDE' } });
      });
      await simular(`${exp}/proxima-accion`, r => {
        lecturas++;
        return r.fulfill({ json: { expediente_id: casos.borrador.exp, codigo: 'REGISTRAR_FORMALIZACION',
          etiqueta: 'Registrar formalización', documento_op_id: adicional.id, circuito_legacy: false } });
      });
      await abrir('borrador');
      await tab(/^Documentos/).click();
      await boton(`Ver detalle de ${principal.nombre_archivo}`).first().click();
      await dialogo.getByRole('tab', { name: 'Control económico y contractual' }).click();
      const control = dialogo.getByRole('button', { name: 'Controlar proveedor', exact: true });
      await control.click();
      await dialogo.getByText('Control rechazado en la prueba', { exact: true }).waitFor();
      assert.equal(lecturas, 0);
      await control.click();
      await dialogo.getByRole('heading', { name: 'Disposición 991199/2026', exact: true }).waitFor();
      assert.equal(await dialogo.getByRole('tab', { name: 'Formalización' }).getAttribute('aria-selected'), 'true');
      assert.equal(lecturas, 1);
      assert.equal(intentos, 2);
      await capturar('siguiente-liquidacion');
      assert.deepEqual(escrituras, []);
      console.log(`${width} × ${height}: aperturas, filtros, regreso y confirmaciones explícitas verificados`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
