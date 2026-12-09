export function nombreDeDescarga(disposicion, alternativo) {
  const extendido = disposicion?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  const simple = disposicion?.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i);
  let nombre = simple?.[1] ?? simple?.[2] ?? alternativo;
  if (extendido) {
    try { nombre = decodeURIComponent(extendido.trim()); } catch { /* usar nombre alternativo */ }
  }
  return nombre.split(/[\\/]/).at(-1)?.replace(/[\x00-\x1f\x7f]/g, '').trim() || 'documento';
}

async function errorArchivo(res) {
  const cuerpo = await res.json().catch(() => null);
  const detalle = typeof cuerpo?.detail === 'string' ? cuerpo.detail : '';
  if (res.status === 401) return detalle || 'La sesión no es válida. Volvé a iniciar sesión.';
  if (res.status === 403) return 'No tenés permisos para consultar este archivo.';
  if (res.status === 404) return detalle || 'El documento o su archivo no existe.';
  return detalle || 'No se pudo recuperar el archivo.';
}

export async function transferirArchivoProtegido({ solicitar, modo, nombre, tipoEsperado, exigirNombreServidor, navegador = window }) {
  const vista = modo === 'vista';
  const pestaña = vista ? navegador.open('about:blank', '_blank') : null;
  if (vista && !pestaña) throw new Error('El navegador bloqueó la ventana de vista previa. Permití ventanas emergentes o descargá el PDF.');
  let url;
  try {
    if (pestaña) {
      pestaña.opener = null;
      pestaña.document.title = 'Vista previa de PDF';
      pestaña.document.body.textContent = 'Cargando el PDF…';
    }
    const res = await solicitar();
    if (!res.ok) throw new Error(await errorArchivo(res));
    const contenido = await res.blob();
    if (!contenido.size) throw new Error('El servidor devolvió un archivo vacío.');
    const tipo = contenido.type.toLowerCase().split(';')[0];
    if (vista && tipo !== 'application/pdf') {
      throw new Error('El archivo recibido no es un PDF.');
    }
    if (tipoEsperado && tipo !== tipoEsperado) throw new Error('El archivo recibido no es un documento Word válido.');
    const nombreServidor = res.headers.get('Content-Disposition');
    if (exigirNombreServidor && !nombreServidor) throw new Error('El servidor no informó el nombre del archivo Word.');
    if (pestaña?.closed) return;
    const objeto = navegador.URL.createObjectURL(contenido);
    url = objeto;
    if (pestaña) {
      pestaña.location.replace(objeto);
      const vigilancia = navegador.setInterval(() => {
        if (pestaña.closed) {
          navegador.clearInterval(vigilancia);
          navegador.URL.revokeObjectURL(objeto);
        }
      }, 1000);
    } else {
      const enlace = navegador.document.createElement('a');
      enlace.href = objeto;
      enlace.download = nombreDeDescarga(nombreServidor, nombre);
      navegador.document.body.appendChild(enlace);
      try { enlace.click(); } finally { enlace.remove(); }
      // El navegador puede empezar a consumir el Blob después del clic.
      navegador.setTimeout(() => navegador.URL.revokeObjectURL(objeto), 60_000);
    }
  } catch (error) {
    if (url) navegador.URL.revokeObjectURL(url);
    if (pestaña && !pestaña.closed) pestaña.close();
    if (error instanceof TypeError) throw new Error('No se pudo conectar para recuperar el archivo.');
    throw error;
  }
}
