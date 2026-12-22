const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { chromium } = require(process.env.PRE01_PLAYWRIGHT_MODULE || 'playwright');

async function iniciar(pagina, email, password) {
  await pagina.goto(process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5179');
  await pagina.getByLabel('Correo electrónico').fill(email);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(password);
  await pagina.getByRole('button', { name: 'Ingresar' }).click();
}

async function verificar() {
  const navegador = await chromium.launch({ executablePath: process.env.PRE01_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const pagina = await navegador.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      pagina.setDefaultTimeout(10000);
      await iniciar(pagina, process.env.ADM_D1_EMAIL, process.env.ADM_D1_PASSWORD);
      const boton = (name) => pagina.getByRole('button', { name, exact: typeof name === 'string' });
      await boton('Administración').click();
      await boton(/^Usuarios y plantillas/).click();
      await boton('+ Nuevo usuario').click();
      const alta = pagina.getByRole('dialog', { name: 'Nuevo usuario' });
      await alta.waitFor();
      const separacion = await alta.locator('label').first().evaluate((label) => {
        const texto = new Range();
        texto.selectNodeContents(label.firstChild);
        return label.querySelector('input').getBoundingClientRect().top - texto.getBoundingClientRect().bottom;
      });
      assert(separacion >= 6 && separacion <= 10);
      const email = `sintetico-${randomBytes(6).toString('hex')}@example.invalid`;
      const clave = randomBytes(24).toString('base64url');
      if (process.env.ADM_D1_CAPTURAS) await pagina.screenshot({
        path: path.join(process.env.ADM_D1_CAPTURAS, `alta-${width}x${height}.png`),
      });
      await alta.getByLabel('Apellido y nombre').fill('Operadora sintética de prueba');
      await alta.getByLabel('Correo electrónico').fill(email);
      await alta.getByLabel('Rol').selectOption('OPERADOR');
      await alta.getByLabel('Contraseña temporal').fill(clave);
      await alta.getByRole('button', { name: 'Guardar' }).click();
      const fila = pagina.getByRole('row', { name: new RegExp(email) });
      await fila.waitFor();
      await pagina.getByLabel('Buscar usuario').fill(email);
      const tablaUsuarios = pagina.getByRole('table').filter({ has: pagina.getByRole('columnheader', { name: 'Apellido y nombre' }) });
      assert.equal(await tablaUsuarios.getByRole('row').count(), 2);
      await boton('Consultar historial de usuarios').click();
      await pagina.locator('.admin-historial summary').first().waitFor();
      await pagina.locator('.admin-usuarios-historial summary').first().click();
      const respuestas = await pagina.request.get((process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5179') + '/auth/usuarios/historial', {
        headers: { Authorization: 'Bearer ' + await pagina.evaluate(() => sessionStorage.getItem('sigd_st_session_token')) },
      });
      assert(respuestas.ok());
      const auditoria = await respuestas.text();
      assert(!auditoria.includes(clave));
      assert(!/"(?:password|password_hash|token|token_hash|access_token)"\s*:/.test(auditoria));
      assert(await pagina.evaluate(() => devicePixelRatio === 1 &&
        document.querySelector('.administracion-page').scrollWidth <= document.querySelector('.administracion-page').clientWidth + 1));
      if (process.env.ADM_D1_CAPTURAS) await pagina.screenshot({
        path: path.join(process.env.ADM_D1_CAPTURAS, `usuarios-${width}x${height}.png`),
      });
      for (const [accion, nombre] of [['Modificar', 'modificacion'], ['Restablecer contraseña', 'restablecimiento']]) {
        await fila.getByRole('button', { name: accion, exact: true }).click();
        await pagina.getByRole('dialog').waitFor();
        if (process.env.ADM_D1_CAPTURAS) await pagina.screenshot({
          path: path.join(process.env.ADM_D1_CAPTURAS, `${nombre}-${width}x${height}.png`),
        });
        await pagina.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
      }
      const sujeto = await navegador.newPage({ viewport: { width, height } });
      await iniciar(sujeto, email, clave);
      await sujeto.getByRole('heading', { name: 'Cambiar contraseña temporal' }).waitFor();
      const definitiva = randomBytes(24).toString('base64url');
      await sujeto.getByLabel('Nueva contraseña', { exact: true }).fill(definitiva);
      await sujeto.getByLabel('Confirmar contraseña', { exact: true }).fill(definitiva);
      await sujeto.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click();
      await sujeto.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
      await iniciar(sujeto, email, definitiva);
      await sujeto.getByRole('button', { name: 'Administración', exact: true }).click();
      await sujeto.getByRole('button', { name: /^Usuarios y plantillas/ }).click();
      await sujeto.getByText(/^La gestión de usuarios requiere el rol Administrador\./).waitFor();
      await sujeto.close();
      await fila.getByRole('button', { name: 'Deshabilitar', exact: true }).click();
      await pagina.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
      await fila.getByText('Deshabilitado', { exact: true }).waitFor();
      await pagina.close();
    }
    console.log('Alta, búsqueda, auditoría, primer ingreso y estado verificados con Chrome.');
  } finally { await navegador.close(); }
}

verificar().catch((error) => { console.error(error); process.exitCode = 1; });
