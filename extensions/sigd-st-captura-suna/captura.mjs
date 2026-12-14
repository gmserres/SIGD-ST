function identificarFicha(url) {
  const ficha = new URL(url);
  if (ficha.origin !== 'https://suna.abc.gob.ar' || ficha.username || ficha.password) return null;
  return /^\/novedades\/([0-9]{1,20})\/[^/]+\/?$/.exec(ficha.pathname)?.[1] ?? null;
}

function clipDelDocumento(contenido, zoom) {
  const { x = 0, y = 0, width, height } = contenido ?? {};
  if (![x, y, width, height, zoom].every(Number.isFinite) || zoom <= 0 || width <= 0 || height <= 0) {
    throw new Error('Chrome no informó dimensiones válidas.');
  }
  const izquierda = Math.floor(x * zoom);
  const arriba = Math.floor(y * zoom);
  return {
    x: izquierda, y: arriba, width: Math.ceil((x + width) * zoom) - izquierda,
    height: Math.ceil((y + height) * zoom) - arriba, scale: 1,
  };
}

function prepararFicha() {
  const posicion = { x: scrollX, y: scrollY };
  scrollTo({ left: 0, top: 0, behavior: 'instant' });
  const estilos = Array.from(document.querySelectorAll('.menuAcciones'), (elemento) => {
    const { style } = elemento;
    const original = elemento.getAttribute('style');
    // La opacidad se aplica a toda la barra, incluso si un hijo vuelve a ser visible.
    const propiedades = [['transition-property', 'none'], ['opacity', '0']].map(([nombre, temporal]) => {
      const valor = style.getPropertyValue(nombre);
      const prioridad = style.getPropertyPriority(nombre);
      style.setProperty(nombre, temporal, 'important');
      return { nombre, temporal, valor, prioridad };
    });
    return [elemento, original, elemento.getAttribute('style'), propiedades];
  });
  return { estilos, posicion };
}

function medirAreaDocumental() {
  const normalizar = (texto) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const visible = (el) => el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  const controles = ['#GrupoServicioDescripcion', '#SubGrupoServicioDescripcion', '#NivelAreaATR']
    .map((selector) => [...document.querySelectorAll(selector)].find(visible));
  const tablas = [...document.querySelectorAll('table')].filter((el) => visible(el) &&
    (el.matches('.tablaObservaciones') || [...el.querySelectorAll('th')].some((celda) =>
      /^comentarios?$/.test(normalizar(celda.innerText)))));
  const rotulos = [...document.querySelectorAll('legend, label, h1, h2, h3, h4, h5, strong, span, div, p')]
    .filter((el) => visible(el) && !el.closest('table') && !el.querySelector('table'));
  const buscar = (patron, texto = (el) => el.innerText ?? '') =>
    rotulos.filter((el) => patron.test(normalizar(texto(el))))
    .sort((a, b) => a.innerText.length - b.innerText.length)[0];
  const patronEstablecimiento = /^establecimiento\s+\d{4}[a-z]{2}\d{4}\b/;
  // SUNA antepone el icono Material Icons «school» al nodo de texto del rótulo.
  const establecimiento = buscar(patronEstablecimiento, (el) => [...el.childNodes]
    .filter((nodo) => nodo.nodeType === Node.TEXT_NODE).map((nodo) => nodo.textContent).join(''))
    ?? buscar(patronEstablecimiento);
  const recursos = buscar(/^asignar recursos? para (?:su )?ejecucion\b/);
  const motivos = buscar(/^motivos para desestimar\b/);
  if (tablas.length !== 1 || controles.some((el) => !el) || !establecimiento || !recursos || !motivos) return null;

  const tabla = tablas[0];
  const rectTabla = tabla.getBoundingClientRect();
  const rectEstablecimiento = establecimiento.getBoundingClientRect();
  const encabezado = [...document.querySelectorAll('header, [role="banner"], .navbar, .header-institucional')]
    .find((el) => visible(el) && el.getBoundingClientRect().bottom <= rectEstablecimiento.top);
  const patronMarca = /^(direccion general de cultura y educacion|gobierno de la provincia)\b/;
  const marca = encabezado ?? buscar(patronMarca) ?? [...document.querySelectorAll('img[alt]')]
    .find((el) => visible(el) && patronMarca.test(normalizar(el.alt)));
  if (!marca) return null;
  const superior = marca.getBoundingClientRect().top;
  const inferior = rectTabla.bottom;
  const elementos = [establecimiento, ...controles, recursos, motivos, tabla];
  const cajas = elementos.map((el) => el.getBoundingClientRect());
  if (cajas.some((r) => r.top < superior || r.bottom > inferior + 1)) return null;
  for (const el of elementos) {
    const panel = el.closest('fieldset, .panel, .card');
    const r = panel?.getBoundingClientRect();
    if (r && r.top >= superior && r.bottom <= inferior + 1) cajas.push(r);
  }
  const contenidoMarca = [...marca.querySelectorAll('img, svg, a, button, span, strong, h1, h2')]
    .filter((el) => visible(el) && !el.querySelector('img, svg, span, strong'));
  cajas.push(...(contenidoMarca.length ? contenidoMarca : [marca]).map((el) => el.getBoundingClientRect()));
  const izquierda = Math.max(0, Math.min(...cajas.map((r) => r.left)));
  const bordesPaneles = elementos.map((el) => el.closest('.box, fieldset, .panel, .card')?.getBoundingClientRect())
    .filter((r) => r && r.width > 0);
  const bordeDerecho = Math.max(...cajas.map((r) => r.right), ...bordesPaneles.map((r) => r.right));
  const derecha = Math.min(bordeDerecho + 8, document.documentElement.scrollWidth - scrollX);
  return { x: izquierda + scrollX, y: superior + scrollY, width: derecha - izquierda, height: inferior - superior };
}

export async function capturarSolicitud(api, tab) {
  const id = identificarFicha(tab.url);
  if (!id || !tab.active || tab.status !== 'complete') throw new Error('Abrí una solicitud SUNA y esperá a que cargue.');

  const destino = { tabId: tab.id };
  let data;
  await api.debugger.attach(destino, '1.3');
  try {
    const zoom = await api.tabs.getZoom(tab.id);
    const { result, exceptionDetails } = await api.debugger.sendCommand(destino, 'Runtime.evaluate', {
      expression: `(${prepararFicha.toString()})()`,
    });
    if (exceptionDetails) throw new Error('No se pudo preparar la ficha.');
    try {
      const medicion = await api.debugger.sendCommand(destino, 'Runtime.evaluate', {
        expression: `(${medirAreaDocumental.toString()})()`, returnByValue: true,
      });
      if (medicion.exceptionDetails || !medicion.result?.value) throw new Error('No se encontró el área documental completa.');
      const clip = clipDelDocumento(medicion.result.value, zoom);
      ({ data } = await api.debugger.sendCommand(destino, 'Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: true, clip,
      }));
    } finally {
      if (result?.objectId) {
        const restauracion = await api.debugger.sendCommand(destino, 'Runtime.callFunctionOn', {
          objectId: result.objectId, functionDeclaration: `function () {
            for (const [elemento, original, temporal, propiedades] of this.estilos) {
              if (elemento.getAttribute('style') === temporal) {
                if (original === null) elemento.removeAttribute('style');
                else elemento.setAttribute('style', original);
              } else {
                for (const { nombre, temporal, valor, prioridad } of propiedades) {
                  if (elemento.style.getPropertyValue(nombre) !== temporal ||
                    elemento.style.getPropertyPriority(nombre) !== 'important') continue;
                  if (valor) elemento.style.setProperty(nombre, valor, prioridad);
                  else elemento.style.removeProperty(nombre);
                }
              }
            }
            scrollTo({ left: this.posicion.x, top: this.posicion.y, behavior: 'instant' });
          }`,
        });
        if (restauracion.exceptionDetails) throw new Error('No se pudo restaurar la barra flotante.');
      }
    }
  } finally {
    await api.debugger.detach(destino);
  }

  const actual = await api.tabs.get(tab.id);
  if (actual.url !== tab.url || actual.status !== 'complete') throw new Error('La ficha cambió durante la captura.');
  if (!data?.startsWith('iVBORw0KGgo')) throw new Error('Chrome no devolvió un PNG.');

  return api.downloads.download({
    url: `data:image/png;base64,${data}`, filename: `SUNA_${id}.png`, conflictAction: 'uniquify', saveAs: false,
  });
}
