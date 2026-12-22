const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PRE01_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const navegador = await chromium.launch({ executablePath: process.env.PRE01_BROWSER_PATH });
  try {
    for (const [rol, ancho, alto] of [
      ['ADMINISTRADOR', 1920, 1080], ['ADMINISTRADOR', 1366, 768],
      ['SECRETARIO_TECNICO', 1366, 768], ['OPERADOR', 1366, 768], ['CONSULTA', 1366, 768],
    ]) {
      const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1 });
      pagina.setDefaultTimeout(10000);
      const usuario = { id: 'adm01', nombre: 'Usuario sintético ADM-01', rol };
      let parametros = { organismo: 'Consejo Escolar de General Alvarado', distrito: 'General Alvarado', codigo_distrito: '033',
        localidad: 'Miramar', provincia: 'Buenos Aires', dependencia: 'DGCyE', moneda: 'ARS',
        zona_horaria: 'America/Argentina/Buenos_Aires', ejercicio: 2026 };
      const uc = { id_configuracion: 'adm01-uc', valor_uc: '1677.00', moneda: 'ARS', resolucion: 'Norma sintética',
        organismo_emisor: 'Organismo de prueba', fecha_inicio_vigencia: '2026-01-01', fecha_fin_vigencia: null, rangos: [] };
      let historial = [];
      let guardados = 0;
      let consultasUC = 0;
      let consultasPlantillas = 0;
      let consultasEstablecimientos = 0;
      await pagina.route('**/src/api/config.ts', (ruta) => ruta.fulfill({
        contentType: 'text/javascript', body: 'export const API_URL = ""',
      }));
      await pagina.route(/^https?:\/\/[^/]+\/(auth|catalogos|mesa-control|solicitudes|expedientes|decisiones|proveedores)(\/|\?|$)/, (ruta) => {
        const req = ruta.request();
        const recurso = new URL(req.url()).pathname;
        if (recurso === '/auth/login') return ruta.fulfill({ json: { access_token: 'prueba', usuario } });
        if (recurso === '/auth/me') return ruta.fulfill({ json: usuario });
        if (recurso === '/mesa-control') return ruta.fulfill({ json: {
          indicadores: { solicitudes: 0, activos: 0, validacion: 0, disposiciones: 0 },
          trabajos: [], alertas: [], actividad: [], acciones: {}, fondos: [], prioridades: [], total: 0, por_pagina: 8,
        } });
        if (recurso.endsWith('/administracion/parametros')) {
          if (req.method() === 'PUT') {
            guardados++;
            const { motivo, ...nuevo } = req.postDataJSON();
            assert.equal(motivo, 'Verificación sintética');
            historial = [{ accion: 'PARAMETROS', usuario_id: usuario.id, motivo, registrada_en: '2026-12-21T19:00:00Z',
              anterior: parametros, nuevo }];
            parametros = nuevo;
          }
          return ruta.fulfill({ json: parametros });
        }
        if (recurso.endsWith('/configuracion/historial')) return ruta.fulfill({ json: historial });
        if (recurso.endsWith('/uc/fecha-institucional')) return ruta.fulfill({ json: '2026-12-21' });
        if (recurso.endsWith('/administracion/uc')) {
          consultasUC++;
          assert.equal(req.method(), 'GET');
          return ruta.fulfill({ json: [uc] });
        }
        if (recurso === '/catalogos/fondos-operativos') return ruta.fulfill({
          json: [{ codigo: 'FONDO_COMPENSADOR', denominacion: 'Fondo Compensador', operativo: true }],
        });
        if (recurso === '/catalogos/plantillas-documentales') {
          consultasPlantillas++;
          return ruta.fulfill({ json: [{
            denominacion: 'Disposición de Fondo Compensador', documento: 'Disposición', fondo: 'Fondo Compensador',
            estado: 'Implementada', formato_salida: 'DOCX', responsable: 'Secretaría Técnica',
            recursos: [{ identificador: 'disposicion_fc_presentacion.docx', funcion: 'Modelo Word', version: null }],
          }] });
        }
        if (recurso === '/catalogos/fondos-institucionales') return ruta.fulfill({ json: [
          { codigo: 'FC', denominacion: 'Fondo Compensador', operativo: true },
          { codigo: 'CUFP', denominacion: 'Cuenta Única de Fondos Presupuestarios', operativo: false },
          { codigo: 'SAE', denominacion: 'Servicio Alimentario Escolar', operativo: false },
          { codigo: 'FP', denominacion: 'Fondos Propios', operativo: false },
        ] });
        if (recurso.endsWith('/establecimientos/administracion')) {
          consultasEstablecimientos++;
          return ruta.fulfill({ json: [{ id: 'adm-esc', clave_provincial: 'ADM-001', activo: true,
            nombre_abreviado: 'EP N° 5', nombre_completo: 'Escuela sintética', tipo: 'EP' }] });
        }
        if (recurso === '/proveedores') return ruta.fulfill({ json: [
          { id_proveedor: 'adm-prov', cuit: '27123456780', razon_social: 'Proveedor sintético ADM-01', activo: true },
        ] });
        return ruta.fulfill({ json: [] });
      });
      const boton = (name) => pagina.getByRole('button', { name, exact: typeof name === 'string' });
      const verificarCabecera = async () => {
        const cabecera = pagina.locator('.admin-seccion-cabecera');
        const titulo = await cabecera.getByRole('heading').boundingBox();
        const volver = await boton('Volver a Administración').boundingBox();
        assert(titulo && volver && Math.abs(titulo.y + titulo.height / 2 - volver.y - volver.height / 2) <= 1);
      };
      const capturar = async (vista) => {
        assert.equal(await pagina.evaluate(() => devicePixelRatio), 1);
        assert(await pagina.evaluate(() => document.querySelector('.administracion-page').scrollWidth <=
          document.querySelector('.administracion-page').clientWidth + 1));
        if (rol === 'ADMINISTRADOR' && process.env.ADM01_CAPTURAS) {
          await pagina.screenshot({ path: path.join(process.env.ADM01_CAPTURAS, `${vista}-${ancho}x${alto}.png`) });
        }
      };
      await pagina.goto(process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5174');
      await pagina.getByLabel('Correo electrónico').fill('adm01@example.invalid');
      await pagina.getByLabel('Contraseña').fill('prueba');
      await boton('Ingresar').click();
      await boton('Administración').click();
      await boton(/^Parámetros institucionales/).waitFor();
      await capturar('01-navegacion');
      await boton(/^Parámetros institucionales/).click();
      await verificarCabecera();
      await pagina.getByText('DGCyE', { exact: true }).waitFor();
      assert.equal(await pagina.getByLabel('Denominación', { exact: true }).count(), 0);
      assert.equal(consultasUC, 0);
      assert.equal(consultasEstablecimientos, 0);
      await capturar('02-parametros');
      const gestiona = rol === 'ADMINISTRADOR' || rol === 'SECRETARIO_TECNICO';
      assert.equal(await boton('Editar parámetros').count(), Number(gestiona));
      assert.equal(await boton('Consultar historial de configuración').count(), Number(gestiona));
      if (gestiona) {
        await boton('Editar parámetros').click();
        await capturar('02-parametros-edicion');
        assert(await boton('Guardar parámetros').locator('..').getByRole('button', { name: 'Consultar historial de configuración' }).isVisible());
        await pagina.getByLabel('Localidad de emisión').fill('Localidad de validación');
        await pagina.getByLabel('Motivo', { exact: true }).fill('Verificación sintética');
        pagina.once('dialog', async (dialogo) => { assert.match(dialogo.message(), /cambios pendientes/); await dialogo.dismiss(); });
        await boton('Volver a Administración').click();
        await boton('Guardar parámetros').waitFor();
        pagina.once('dialog', (dialogo) => dialogo.accept());
        await boton('Volver a Administración').click();
        await boton(/^Parámetros institucionales/).click();
        assert.equal(await pagina.getByLabel('Localidad de emisión').inputValue(), 'Localidad de validación');
        assert.equal(guardados, 0);
        await boton('Guardar parámetros').click();
        await pagina.getByText('Parámetros guardados.').waitFor();
        await boton('Consultar historial de configuración').click();
        await pagina.getByText(/Verificación sintética/).waitFor();
        assert.equal(guardados, 1);
      }
      await boton('Volver a Administración').click();
      await boton(/^Catálogos administrativos/).click();
      await verificarCabecera();
      const establecimientos = pagina.getByRole('region', { name: 'Administración de establecimientos' });
      if (rol === 'ADMINISTRADOR') {
        await establecimientos.getByText('ADM-001', { exact: true }).waitFor();
        assert.equal(await pagina.getByRole('heading', { name: 'Proveedores', exact: true }).count(), 0);
        await capturar('03-establecimientos');
        await establecimientos.getByLabel('Buscar por código, nombre o tipo').fill('ADM-001');
        await boton('Proveedores').click();
        await pagina.getByText('Proveedor sintético ADM-01', { exact: true }).waitFor();
        assert.equal(await pagina.getByText('Maestro persistente', { exact: true }).count(), 0);
        assert.equal(await establecimientos.count(), 0);
        await capturar('04-proveedores');
        await boton('Establecimientos').click();
        assert.equal(await establecimientos.getByLabel('Buscar por código, nombre o tipo').inputValue(), 'ADM-001');
      } else {
        await pagina.getByText('Proveedor sintético ADM-01', { exact: true }).waitFor();
        assert.equal(consultasEstablecimientos, 0);
        assert.equal(await boton('Importar desde CSV').count(), Number(gestiona));
      }
      await boton('Volver a Administración').click();
      await boton(/^Fondos y Unidad de Contratación/).click();
      await verificarCabecera();
      const tablaFondos = pagina.locator('.admin-fondos').getByRole('table');
      await tablaFondos.getByText('Cuenta Única de Fondos Presupuestarios', { exact: true }).waitFor();
      assert.deepEqual(await tablaFondos.locator('tbody tr td:first-child').allTextContents(), ['FC', 'CUFP', 'SAE', 'FP']);
      assert.equal(await tablaFondos.getByText('Pendiente de implementación', { exact: true }).count(), 3);
      assert.equal(await pagina.locator('.admin-fondos').getByRole('button').count(), 0);
      await capturar('05-fondos');
      await boton('Unidad de Contratación').click();
      await pagina.getByText(/^Norma sintética/).waitFor();
      assert.equal(await boton('+ Nuevo valor de la UC').count(), Number(gestiona));
      await pagina.getByLabel('Consultar valor de la UC a la fecha:').fill('2026-03-01');
      const consultaFechada = pagina.waitForResponse((respuesta) => respuesta.url().includes('/administracion/uc?fecha=2026-03-01'));
      await boton('Consultar').click();
      assert.equal((await consultaFechada).status(), 200);
      assert.equal(consultasUC, 2);
      await capturar('05-fondos-uc');
      await boton('Volver a Administración').click();
      await boton(/^Usuarios y plantillas/).click();
      await verificarCabecera();
      const plantillas = pagina.getByRole('region', { name: 'Plantillas documentales' });
      if (rol === 'ADMINISTRADOR') {
        await boton('+ Nuevo usuario').waitFor();
        assert.equal(await boton('Usuarios').getAttribute('aria-pressed'), 'true');
        assert.equal(await plantillas.count(), 0);
        assert.equal(consultasPlantillas, 0);
        await boton('Plantillas documentales').click();
        assert.equal(await boton('+ Nuevo usuario').count(), 0);
      } else {
        assert.equal(await boton('Usuarios').count(), 0);
        assert.equal(await boton('Plantillas documentales').count(), 0);
      }
      if (gestiona) {
        await plantillas.getByText('Sin versión registrada', { exact: true }).waitFor();
        assert.equal(await plantillas.getByRole('button').count(), 0);
        assert.equal(await plantillas.getByRole('link').count(), 0);
        assert.equal(consultasPlantillas, 1);
      } else {
        assert.equal(await plantillas.count(), 0);
        assert.equal(consultasPlantillas, 0);
      }
      assert.equal(await pagina.getByRole('heading', { name: 'Valor vigente de la UC' }).isVisible(), false);
      await capturar('06-usuarios-plantillas');
      if (rol === 'ADMINISTRADOR') {
        await boton('Usuarios').click();
        await boton('+ Nuevo usuario').waitFor();
        assert.equal(await plantillas.count(), 0);
        await capturar('06-usuarios');
      }
      await boton('Expedientes').click();
      await boton('Administración').click();
      await pagina.getByRole('heading', { name: 'Usuarios y plantillas' }).waitFor();
      await pagina.close();
    }
    console.log('ADM-01-B verificada en Chrome con cuatro roles y dos resoluciones.');
  } finally {
    await navegador.close();
  }
}

verificar().catch((error) => { console.error(error); process.exitCode = 1; });
