// Run against local Vite with Playwright and a browser available in the test environment.
// E5B_PLAYWRIGHT_MODULE and E5B_BROWSER_PATH can point to a preinstalled runtime.
const { chromium } = require(process.env.E5B_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
const base = process.env.E5B_FRONTEND_URL || 'http://127.0.0.1:5174';
const browser = await chromium.launch({executablePath: process.env.E5B_BROWSER_PATH, headless: true});
try {
for (const [width,height] of [[1920,1080],[1366,768]]) {
  const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  page.setDefaultTimeout(6000);
  page.on('pageerror', e=>console.log('pageerror',e.message));
  const draft = () => ({
    id_borrador:'fixture',version:1,estado:'BORRADOR_PLANTILLA',modificado_manualmente:false,
    actualizado:'2026-12-09T15:00:00Z',actualizado_por_nombre:'Secretaría de prueba',
    numero_disposicion:null,visto:'Visto inicial',considerando:'Considerando inicial',dispone:'Texto inicial',obsoleto:false
  });
  let formalizaciones=0;
  let saved=draft(), put=0, regen=0, emitted=0, fail=false;
  let bloqueoNormativo=true;
  let lastPut, lastEmit, lastRegen, act=null;
  await page.route('**/e5b-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><div id="root"></div><script type="module">await import("/tests/fixtures/disposicionE5B.tsx");</script></body></html>'}));
  await page.route('**/src/api/config.ts', r=>r.fulfill({
    contentType:'text/javascript',body:'export const API_URL = ""',
  }));
  await page.route('**/disposiciones/acto-fixture/formalizacion', async r=> {
    assert.equal(r.request().method(),'POST');
    formalizaciones++;
    act={...act,estado_formalizacion:'FORMALIZADA',fecha_formalizacion:'2026-12-09',
      usuario_registro_formalizacion:'Secretaría de prueba'};
    return r.fulfill({json:act});
  });
  await page.route('**/expedientes/E5B-FIXTURE/**', async r=>{
    const req=r.request(), url=new URL(req.url()), method=req.method(), path=url.pathname;
    const respuesta=(json,status=200)=>r.fulfill({status,json,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,PUT,POST,OPTIONS','access-control-allow-headers':'*'}});
    if(method==='OPTIONS') return respuesta({});
    if(path.endsWith('/habilitacion-proveedor')) return respuesta({estado:'HABILITADO'});
    if(path.endsWith('/disposicion/habilitacion')) return respuesta({
      habilitada:!bloqueoNormativo, ejercicio_imputacion_documental:null,
      motivos:bloqueoNormativo ? [{codigo:'FUNDAMENTO_INCOMPLETO',descripcion:'Fundamento documental incompleto'}] : [],
    });
    if(path.endsWith('/vista-previa')) return saved.obsoleto ? respuesta({detail:{mensaje:'Cambiaron los datos de origen.'}},409) : respuesta({...saved,texto:'Vista del Word'});
    if(path.endsWith('/borrador') && method==='GET') return respuesta(saved);
    if(path.endsWith('/borrador') && method==='PUT') {
      put++; lastPut=req.postDataJSON();
      await new Promise(resolve=>setTimeout(resolve,180));
      if(fail) return respuesta({detail:'Error de guardado de prueba'},500);
      if(lastPut.version!==saved.version) return respuesta({detail:'El borrador cambió.'},409);
      saved={...saved,...lastPut,version:saved.version+1,modificado_manualmente:saved.modificado_manualmente || lastPut.visto!==saved.visto};
      return respuesta(saved);
    }
    if(path.endsWith('/borrador') && method==='POST') {
      regen++; lastRegen=url.searchParams;
      saved={...draft(),numero_disposicion:saved.numero_disposicion,version:saved.version+1};
      return respuesta(saved);
    }
    if(path.endsWith('/disposicion') && method==='POST') {
      emitted++; lastEmit=req.postDataJSON();
      await new Promise(resolve=>setTimeout(resolve,180));
      act={id_disposicion:'acto-fixture',expediente_id:'E5B-FIXTURE',documento_op_id:'DOC-000001',numero_disposicion:saved.numero_disposicion,numero_op:'123/2026',fecha_emision:'2026-12-09T15:00:00Z',estado_formalizacion:'PENDIENTE',texto_emitido:'Texto del acto',fondo_interviniente:'FONDO_COMPENSADOR',importe:10000,ruta_docx:'fixture.docx'};
      return respuesta(act,201);
    }
    return respuesta({},404);
  });
  const wait=async (fn)=>{for(let n=0;n<120;n++){ if(await fn()) return; await page.waitForTimeout(50); } throw Error('Condición no alcanzada: '+await page.locator('body').innerText()); };
  const button=(name)=>page.getByRole('button',{name,exact:true});
  const tab=(name)=>page.getByRole('tab',{name,exact:true});
  const text=(name)=>page.locator('[role=tabpanel]:visible').getByText(name,{exact:true}).first();
  await page.goto(new URL('/e5b-fixture',base).href);
  await tab('Texto de la disposición').click({timeout:10000});
  const numero=page.getByRole('textbox',{name:'Número de disposición',exact:true});
  await numero.waitFor();
  assert.equal(regen,0);
  const guardar=button('Guardar borrador'), emitir=button('Emitir Disposición');
  await text('Fundamento documental incompleto').waitFor();
  assert(await guardar.isDisabled());
  await numero.fill('148/2026');
  assert(await guardar.isEnabled());
  await guardar.evaluate(e=>{e.click();e.click()});
  await wait(()=>text('Borrador guardado.').isVisible());
  assert(await emitir.isDisabled());
  assert.equal(emitted,0);
  assert.equal(put,1); assert.equal(lastPut.version,1); assert.equal(lastPut.numero_disposicion,'148/2026');
  assert(await guardar.isDisabled());
  await button('Cerrar').click();
  bloqueoNormativo=false;
  await button('Volver a la disposición').click();
  assert.equal(await tab('General').getAttribute('aria-selected'),'true');
  await tab('Texto de la disposición').click();
  await wait(async ()=>await numero.inputValue() === '148/2026');
  assert.equal(regen,0);
  await button('Editar texto').click();
  const visto=page.getByRole('textbox',{name:'VISTO',exact:true});
  await visto.fill('Edición manual local');
  assert(await guardar.isEnabled()); assert(await emitir.isDisabled());
  fail=true; await guardar.click();
  await wait(()=>text('El servidor no pudo completar la operación. Volvé a intentar.').isVisible());
  assert.equal(await visto.inputValue(),'Edición manual local');
  assert(!(await text('Borrador guardado.').isVisible()));
  fail=false;
  assert(await page.evaluate(() => {
    const salida = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(salida);
    return salida.defaultPrevented;
  }));
  await page.keyboard.press('Escape');
  await wait(()=>button('Guardar y continuar').isVisible());
  await button('Cancelar').click(); assert.equal(await visto.inputValue(),'Edición manual local');
  await page.locator('#cambiar-expediente').evaluate(e=>e.click());
  await button('Guardar y continuar').click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await button('Volver a la disposición').click();
  await tab('Texto de la disposición').click();
  await button('Editar texto').click();
  assert.equal(await visto.inputValue(),'Edición manual local');
  page.once('dialog',dialog=>dialog.dismiss()); await button('Regenerar').click();
  assert.equal(regen,0); assert.equal(await visto.inputValue(),'Edición manual local');
  await visto.fill('Cambio sin guardar');
  page.once('dialog',dialog=>dialog.accept()); await button('Regenerar').click();
  await wait(()=>regen===1 && text('Borrador regenerado. Revisá el texto antes de emitir la Disposición.').isVisible());
  assert.equal(lastRegen.get('version'),'3'); assert.equal(lastRegen.get('confirmar_reemplazo'),'true');
  assert.equal(await visto.inputValue(),'Visto inicial');
  await numero.fill('149/2026'); await visto.fill('Edición en conflicto');
  saved={...saved,version:saved.version+1,visto:'Edición de otra sesión',obsoleto:true};
  await guardar.click();
  await wait(()=>text('Otro usuario u operación modificó el borrador.').isVisible());
  assert.equal(await visto.inputValue(),'Edición en conflicto'); assert.equal(await numero.inputValue(),'149/2026');
  assert(await emitir.isDisabled());
  await text('Consultar el borrador vigente').click();
  page.once('dialog',dialog=>dialog.accept()); await button('Cargar borrador vigente').click();
  await wait(()=>text('Cambiaron los datos de origen.').isVisible()); assert(await emitir.isDisabled());
  await button('Regenerar').click(); await wait(()=>regen===2 && emitir.isEnabled());
  await button('Vista previa').click();
  const dialog=page.getByRole('dialog');
  const bounds=await dialog.boundingBox();
  assert(bounds && bounds.x>=0 && bounds.y>=0 && bounds.x+bounds.width<=width+1 && bounds.y+bounds.height<=height+1,JSON.stringify(bounds));
  assert.equal(await page.evaluate(()=>window.devicePixelRatio),1);
  if (process.env.E5B_SCREENSHOTS) await page.screenshot({
    path:require('node:path').join(process.env.E5B_SCREENSHOTS,'e5b-'+width+'.png'),
  });
  await emitir.evaluate(e=>{e.click();e.click()});
  await wait(()=>text('Disposición 148/2026 emitida correctamente.').isVisible());
  assert.equal(emitted,1); assert.equal(lastEmit.version_borrador,saved.version); assert.equal(lastEmit.texto_confirmado.visto,saved.visto);
  assert(await button('Descargar Word').isVisible());
  assert.equal(await tab('Formalización').getAttribute('aria-selected'),'true');
  assert.equal(formalizaciones,0);
  await button('Registrar formalización').click();
  await page.getByLabel('Fecha de formalización').fill('2026-12-09');
  await button('Confirmar formalización').click();
  await wait(()=>text('Formalizada').isVisible());
  assert.equal(formalizaciones,1);
  const confirmacionFormalizacion = text('Formalización registrada. El estado, los indicadores y el historial se están actualizando.');
  assert(await confirmacionFormalizacion.isVisible());
  await button('Cerrar').click();
  await button('Volver a la disposición').click();
  assert.equal(await tab('General').getAttribute('aria-selected'),'true');
  await tab('Formalización').click();
  assert(await text('Formalizada').isVisible());
  assert(!(await confirmacionFormalizacion.isVisible()));
  await button('Cerrar').click();
  await button('Consultar disposición archivada').click();
  await tab('Formalización').click();
  assert(await text('Formalizada').isVisible());
  assert(!(await confirmacionFormalizacion.isVisible()));
  assert(await button('Descargar Word').isVisible());
  console.log(width+' x '+height+' al 100%: guardado, abandono, regeneración, conflicto, obsolescencia, emisión y consulta OK');
  await page.close();
}
} finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
