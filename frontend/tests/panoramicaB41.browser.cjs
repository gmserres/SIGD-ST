const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.B42_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const { B42_FRONTEND, B42_API, B41_CASO, B42_CUENTA, B41_CAPTURAS } = process.env;
  const caso = JSON.parse(await fs.readFile(B41_CASO, 'utf8'));
  const cuenta = JSON.parse(await fs.readFile(B42_CUENTA, 'utf8'));
  for (const url of [B42_FRONTEND, B42_API]) {
    assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  }
  if (B41_CAPTURAS) await fs.mkdir(B41_CAPTURAS, { recursive: true });

  const browser = await chromium.launch({ executablePath: process.env.B42_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(10000);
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
      const capturar = async (nombre) => {
        assert(await page.evaluate(() => visualViewport.scale === 1 && devicePixelRatio === 1
          && document.documentElement.scrollWidth <= document.documentElement.clientWidth));
        if (B41_CAPTURAS) await page.screenshot({
          path: join(B41_CAPTURAS, `${nombre}-${width}x${height}.png`), animations: 'disabled',
        });
      };
      const posicion = (e) => e.evaluate((n) => ({ x: n.getBoundingClientRect().x, y: n.getBoundingClientRect().y }));
      const expedientes = () => page.getByRole('navigation', { name: 'Navegación principal' })
        .getByRole('button', { name: 'Expedientes', exact: true }).click();
      await page.goto(B42_FRONTEND);
      await page.getByLabel('Correo electrónico').fill(cuenta.email);
      await page.getByLabel('Contraseña').fill(cuenta.password);
      await boton('Ingresar').click();

      await expedientes();
      await page.getByRole('row').filter({ hasText: caso.numero }).getByRole('button', { name: 'Abrir', exact: true }).click();
      const indicadores = page.locator('.e32-expediente > .ds-indicators > div');
      assert.equal(await indicadores.count(), 4);
      assert.equal(new Set(await indicadores.evaluateAll((nodos) => nodos.map((n) => n.getBoundingClientRect().top))).size, 1);
      const sintesis = page.getByRole('table', { name: 'Síntesis contractual' });
      await sintesis.getByText(caso.proveedor, { exact: true }).first().waitFor();
      assert.equal(await sintesis.locator('tbody tr').count(), 3);
      const proxima = page.getByRole('region', { name: 'Próxima acción del expediente' });
      assert((await proxima.boundingBox()).y < height);
      await capturar('detalle');

      await tab(/^Documentos/).click();
      await page.getByRole('button', { name: new RegExp(`Ver detalle de .*${caso.liquidacion}`) }).click();
      await dialogo.getByRole('tab', { name: 'Control económico y contractual' }).click();
      const ancho = await dialogo.locator('.liquidacion-controles').evaluate((grilla) => {
        const [economia, proveedor] = grilla.children;
        const gap = Number.parseFloat(getComputedStyle(grilla).columnGap);
        return { disponible: grilla.clientWidth, ocupado: economia.offsetWidth + proveedor.offsetWidth + gap };
      });
      assert(Math.abs(ancho.disponible - ancho.ocupado) <= 2);
      const economico = dialogo.locator('.contract-op-card');
      const proveedor = dialogo.getByRole('region', { name: 'Control administrativo del proveedor' });
      await proveedor.getByText(caso.proveedor, { exact: true }).first().waitFor();
      const [izquierda, derecha] = await Promise.all([posicion(economico), posicion(proveedor)]);
      assert.equal(izquierda.y, derecha.y);
      assert(izquierda.x < derecha.x);
      await capturar('liquidacion');
      await dialogo.getByRole('tab', { name: 'Comprobantes y retenciones' }).click();
      const comprobantes = dialogo.getByRole('table', { name: 'Comprobantes detectados' });
      await comprobantes.waitFor();
      assert.equal(await comprobantes.locator('tbody tr').count(), caso.comprobantes);
      await capturar('comprobantes');
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();

      await proxima.getByRole('button', { name: 'Preparar Disposición' }).click();
      const tablaWord = dialogo.locator('.d-tabla-texto').filter({ hasText: '00990603' });
      await tablaWord.waitFor();
      for (const numero of ['00990601', '00990602', '00990603']) {
        assert(await tablaWord.getByText(new RegExp(numero)).count());
      }
      assert(await tablaWord.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await capturar('vista-previa');
      await dialogo.getByRole('button', { name: 'Editar texto', exact: true }).click();
      const campos = await dialogo.locator('.d-editor-datos input').evaluateAll((nodos) => nodos.map((n) => n.getBoundingClientRect().top));
      assert.equal(campos.length, 4);
      assert.equal(new Set(campos).size, 1);
      const visto = dialogo.getByRole('textbox', { name: 'VISTO', exact: true });
      const texto = await visto.inputValue();
      const alturaOriginal = (await visto.boundingBox()).height;
      await visto.fill(`${texto}\n\n${'Párrafo sintético extenso para verificar crecimiento del editor y lectura continua.\n'.repeat(32)}`);
      const alto = await visto.evaluate((n) => ({ campo: n.clientHeight, contenido: n.scrollHeight, estilo: getComputedStyle(n).fieldSizing }));
      assert.equal(alto.estilo, 'content');
      assert(alto.campo > alturaOriginal && alto.contenido <= alto.campo + 1);
      const guardar = dialogo.getByRole('button', { name: 'Guardar borrador' });
      await dialogo.locator('[role=tabpanel]:visible').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const botonGuardar = await guardar.boundingBox();
      assert(botonGuardar.y + botonGuardar.height <= height);
      await dialogo.locator('[role=tabpanel]:visible').evaluate((el) => { el.scrollTop = 0; });
      await capturar('editor');
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await dialogo.getByRole('button', { name: 'Descartar cambios' }).click();

      await expedientes();
      await page.getByRole('button', { name: /Nuevo Expediente Manual/i }).click();
      for (let i = 1; i <= 3; i++) {
        await boton('Agregar contratación').click();
        await page.getByLabel(`Proveedor de contratación ${i}`).selectOption({ label: caso.proveedor });
        await page.getByLabel(`Objeto de contratación ${i}`).fill(`Contratación ${i}. Reparación y mantenimiento integral de las instalaciones eléctricas de los edificios escolares ficticios.`);
        await page.getByLabel(`Importe contratado ${i}`).fill('125000');
      }
      const tabla = page.locator('.expediente-alta .contract-table');
      assert.equal(await tabla.locator('tbody tr').count(), 3);
      assert.equal(await tabla.getByText(caso.proveedor, { exact: true }).filter({ visible: true }).count(), 3);
      assert(await page.locator('.expediente-alta .contract-table-wrap').evaluate((el) => el.scrollWidth <= el.clientWidth));
      await page.evaluate(() => window.scrollTo(0, 0));
      await capturar('alta');
      await page.getByLabel('Quitar contratación 2').click();
      assert.equal(await tabla.locator('tbody tr').count(), 2);
      if (caso.pendienteValidacion) {
        await expedientes();
        await page.getByRole('row').filter({ hasText: caso.pendienteValidacion })
          .getByRole('button', { name: 'Abrir', exact: true }).click();
        await tab(/^Contrataciones/).click();
        const contratos = page.getByRole('table', { name: 'Contrataciones del expediente' });
        await contratos.getByText(caso.proveedor, { exact: true }).waitFor();
        assert.equal(await contratos.locator('tbody tr').count(), 3);
        for (const name of ['Formalizado', 'Ejecución']) {
          assert.equal(await contratos.getByRole('columnheader', { name, exact: true }).evaluate((th) => {
            const rango = document.createRange();
            rango.selectNodeContents(th);
            return rango.getClientRects().length;
          }), 1);
        }
        assert(await contratos.evaluate((el) => el.parentElement.scrollWidth <= el.parentElement.clientWidth));
        const advertencia = page.getByText('Validación administrativa pendiente. La emisión está bloqueada.', { exact: true });
        await advertencia.waitFor();
        assert.equal(await boton('Ir a validar o revalidar').count(), 0);
        const completar = proxima.getByRole('button', { name: 'Completar validación', exact: true });
        assert.equal(await completar.count(), 1);
        await capturar('contrataciones-final');
        await contratos.scrollIntoViewIfNeeded();
        await capturar('tabla-contrataciones-final');
        await completar.click();
        assert.equal(await tab('Validación').getAttribute('aria-selected'), 'true');
        await page.locator('#expediente-validacion').waitFor();
        await advertencia.waitFor();
        await capturar('validacion-final');
      }
      assert.deepEqual(escrituras, []);
      console.log(`${width} × ${height}: cuatro vistas, tres contratos, tres comprobantes y texto extenso OK`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
