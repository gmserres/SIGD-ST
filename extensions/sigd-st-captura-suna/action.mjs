import { capturarSolicitud } from './captura.mjs';

const enCurso = new Set();

async function esperarDescarga(id) {
  let observar;
  try {
    await new Promise((resolve, reject) => {
      const terminar = (estado) => {
        if (estado === 'complete') resolve();
        if (estado === 'interrupted' || !estado) reject(new Error('No se completó la descarga.'));
      };
      observar = (cambio) => {
        if (cambio.id === id && cambio.state) terminar(cambio.state.current);
      };
      chrome.downloads.onChanged.addListener(observar);
      chrome.downloads.search({ id }).then(([archivo]) => terminar(archivo?.state), reject);
    });
  } finally {
    chrome.downloads.onChanged.removeListener(observar);
  }
}

chrome.action.onClicked.addListener(async (tab) => {
  if (enCurso.has(tab.id)) return;
  enCurso.add(tab.id);
  let exito = false;
  try {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
    const descarga = await capturarSolicitud(chrome, tab);
    await esperarDescarga(descarga);
    exito = true;
  } catch {
    // El resultado se informa en el icono.
  } finally {
    enCurso.delete(tab.id);
    await Promise.allSettled([
      chrome.action.setBadgeText({ tabId: tab.id, text: exito ? 'OK' : '!' }),
      chrome.action.setTitle({ tabId: tab.id, title: exito ? 'PNG guardado' : 'No se pudo guardar el PNG' }),
    ]);
  }
});
