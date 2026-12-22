const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PRE01_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const navegador = await chromium.launch({ executablePath: process.env.PRE01_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const pagina = await navegador.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await pagina.goto(process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5174');
      const boton = (name) => pagina.getByRole('button', { name, exact: typeof name === 'string' });
      await pagina.getByLabel('Correo electrónico').fill(process.env.ADM01_EMAIL);
      await pagina.getByLabel('Contraseña').fill(process.env.ADM01_PASSWORD);
      await boton('Ingresar').click();
      await boton('Administración').click();
      await boton(/^Fondos y Unidad de Contratación/).click();
      const fechaRespuesta = pagina.waitForResponse((respuesta) => respuesta.url().endsWith('/uc/fecha-institucional'));
      await boton('Unidad de Contratación').click();
      const hoy = await (await fechaRespuesta).json();
      const siguiente = new Date(hoy + 'T12:00:00Z');
      siguiente.setUTCDate(siguiente.getUTCDate() + 1);
      await pagina.locator('.admin-uc-importe').getByText(/1\.677,00/).waitFor();
      async function capturar(nombre) {
        assert(await pagina.evaluate(() => devicePixelRatio === 1 &&
          document.querySelector('.administracion-page').scrollWidth <=
          document.querySelector('.administracion-page').clientWidth + 1));
        if (process.env.ADM01_CAPTURAS) await pagina.screenshot({
          path: path.join(process.env.ADM01_CAPTURAS, `${nombre}-${width}x${height}.png`),
        });
      }
      await capturar('uc-vigencias');
      if (process.env.ADM01_AUDITORIA === '1') {
        const campoFecha = await pagina.getByLabel('Consultar valor de la UC a la fecha:').boundingBox();
        const consultar = await boton('Consultar').boundingBox();
        assert(consultar.x >= campoFecha.x + campoFecha.width);
        assert(Math.abs(campoFecha.y + campoFecha.height - consultar.y - consultar.height) <= 2);
        await boton('Consultar historial de configuración').click();
        const historial = pagina.locator('.admin-historial');
        for (const accion of ['Alta de nuevo valor de la UC', 'Cierre de vigencia anterior']) {
          await historial.locator('summary').filter({ hasText: accion }).first().click();
        }
        assert.equal(await historial.getByText(/Usuario Administrador sintético ADM-01-C1 · ID/).count(), 2);
        if (process.env.ADM01_CAPTURAS) {
          await historial.screenshot({ path: path.join(process.env.ADM01_CAPTURAS, `uc-auditoria-${width}x${height}.png`) });
        }
        await pagina.close();
        continue;
      }
      await boton('+ Nuevo valor de la UC').click();
      await pagina.getByLabel('Normativa', { exact: true }).fill('Norma sintética futura');
      await pagina.getByLabel('Valor de la UC', { exact: true }).fill('2000,00');
      await pagina.getByLabel('Fecha desde', { exact: true }).fill(siguiente.toISOString().slice(0, 10));
      await pagina.getByLabel('Organismo emisor', { exact: true }).fill('Organismo de prueba');
      assert.equal(await pagina.getByLabel('Límite inferior', { exact: true }).count(), 0);
      assert.equal(await pagina.getByLabel('Motivo del alta UC', { exact: true }).count(), 0);
      await boton('Revisar nuevo valor').click();
      await boton('Confirmar nuevo valor').waitFor();
      await boton('Confirmar nuevo valor').scrollIntoViewIfNeeded();
      await capturar('uc-confirmacion');
      await boton('Cancelar confirmación').click();
      await boton('Revisar nuevo valor').waitFor();
      assert.equal(await pagina.getByLabel('Valor de la UC', { exact: true }).inputValue(), '2000,00');
      await pagina.close();
    }
    console.log('Flujo de UC verificado en ambas resoluciones.');
  } finally {
    await navegador.close();
  }
}

verificar().catch((error) => { console.error(error); process.exitCode = 1; });
