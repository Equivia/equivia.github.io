// La página no lleva la versión escrita: lee las versiones publicadas («Releases») de su propio repositorio.
// Para publicar una nueva basta con crear una Release con el APK. Ver docs/WEB.md.
const enGitHub = location.hostname.endsWith('.github.io');
const usuario = enGitHub ? location.hostname.split('.')[0] : 'Equivia';
// En <cuenta>.github.io/<repositorio>/ el repositorio va en la ruta; en <cuenta>.github.io/ se llama como el propio dominio.
const repositorio = enGitHub ? location.pathname.split('/')[1] || location.hostname : 'equivia.github.io';
const $ = id => document.getElementById(id);

const fecha = iso => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const nombre = release => release.name || release.tag_name;
const apk = release => release.assets.find(a => a.name.toLowerCase().endsWith('.apk') && a.state === 'uploaded');

/** Escribe las notas como texto (nunca como HTML): las líneas con «-» o «*» forman una lista. */
function pintarNotas(texto) {
  let lista = null;
  for (const linea of texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    const punto = /^[-*•]\s+/.test(linea);
    if (punto && !lista) $('notas').append(lista = document.createElement('ul'));
    if (!punto) lista = null;
    const nodo = document.createElement(punto ? 'li' : 'p');
    nodo.textContent = linea.replace(/^([-*•]|#+)\s+/, '').replace(/\*\*/g, '');
    (lista || $('notas')).append(nodo);
  }
}

function mostrarDescarga(url) {
  const esIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  $('descargar').href = url;
  $('descargar').hidden = esIPhone;
  $('iphone').hidden = !esIPhone;
}

async function cargarVersiones() {
  try {
    const respuesta = await fetch(`https://api.github.com/repos/${usuario}/${repositorio}/releases?per_page=10`);
    if (!respuesta.ok) throw new Error(respuesta.status);
    const versiones = (await respuesta.json()).filter(r => !r.draft && apk(r));
    if (!versiones.length) {
      $('version').textContent = 'Todavía no hay ninguna versión';
      $('detalle').textContent = 'Vuelve a abrir este enlace cuando te avisen de que ya está lista.';
      return;
    }
    const [ultima, ...resto] = versiones;
    const archivo = apk(ultima);
    $('version').textContent = nombre(ultima);
    $('detalle').textContent = `${fecha(ultima.published_at)} · ${Math.round(archivo.size / 1e6)} MB`;
    mostrarDescarga(archivo.browser_download_url);
    if (ultima.body?.trim()) {
      pintarNotas(ultima.body);
      $('novedades').hidden = false;
    }
    for (const release of resto) {
      const li = document.createElement('li');
      const enlace = document.createElement('a');
      enlace.href = apk(release).browser_download_url;
      enlace.textContent = nombre(release);
      li.append(enlace, ` · ${fecha(release.published_at)}`);
      $('lista').append(li);
    }
    $('anteriores').hidden = !resto.length;
  } catch {
    // Sin respuesta de GitHub (o con su límite de consultas agotado) se enlaza a la página de la última versión.
    $('version').textContent = 'No se ha podido comprobar la versión';
    $('detalle').textContent = 'El botón abre la página de descargas. Elige allí el archivo que termina en .apk.';
    mostrarDescarga(`https://github.com/${usuario}/${repositorio}/releases/latest`);
  }
}

function mensaje() {
  const tipo = document.querySelector('[name=tipo]:checked').value;
  const lineas = [`Equivia · ${tipo}`, '', $('texto').value.trim(), ''];
  if ($('usada').value.trim()) lineas.push(`Versión: ${$('usada').value.trim()}`);
  if ($('movil').value.trim()) lineas.push(`Móvil: ${$('movil').value.trim()}`);
  return lineas.join('\n').trim();
}

$('opinion').addEventListener('submit', evento => {
  evento.preventDefault();
  // Sin número: cada persona elige el chat, y así el teléfono de nadie queda publicado en la página.
  window.open(`https://wa.me/?text=${encodeURIComponent(mensaje())}`, '_blank', 'noopener');
});

$('copiar').addEventListener('click', async () => {
  if (!$('opinion').reportValidity()) return;
  try {
    await navigator.clipboard.writeText(mensaje());
    $('aviso').textContent = 'Mensaje copiado. Pégalo en el chat de la persona que te pasó este enlace.';
  } catch {
    $('aviso').textContent = 'No se ha podido copiar. Usa el botón de WhatsApp o selecciona el texto a mano.';
  }
});

// Tema claro u oscuro. Las capturas cambian con él, aunque el móvil use el otro.
function ponerTema(tema) {
  const oscuro = tema === 'oscuro';
  document.documentElement.dataset.tema = tema;
  document.querySelectorAll('picture source').forEach(s => { s.media = oscuro ? 'all' : 'not all'; });
  $('pelicula').poster = `img/video-portada-${tema}.webp`;
  document.querySelector('meta[name=theme-color]').content = oscuro ? '#0f1012' : '#f7f7f5';
  $('tema').setAttribute('aria-label', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
}
ponerTema(document.documentElement.dataset.tema);
$('tema').addEventListener('click', () => {
  const tema = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
  ponerTema(tema);
  try { localStorage.setItem('tema', tema); } catch { /* Sin almacenamiento, el cambio dura hasta recargar. */ }
});

// Botón grande sobre la portada del vídeo. Sin JavaScript quedan los controles del navegador.
const pelicula = $('pelicula');
pelicula.controls = false;
$('reproducir').hidden = false;
$('reproducir').addEventListener('click', () => {
  $('reproducir').hidden = true;
  pelicula.controls = true;
  pelicula.focus();
  pelicula.play().catch(() => {});
});

// El menú se cierra al elegir una sección, al pulsar fuera o con Escape.
const menu = document.querySelector('.menu');
document.addEventListener('click', evento => {
  if (evento.target.closest('.menu a') || !menu.contains(evento.target)) menu.open = false;
});
document.addEventListener('keydown', evento => {
  if (evento.key === 'Escape') menu.open = false;
});

// Chrome en Android puede decir el modelo del móvil; se puede corregir antes de enviar.
navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']).then(d => {
  if (d.model && !$('movil').value) $('movil').value = `${d.model} (Android ${d.platformVersion.split('.')[0]})`;
}).catch(() => {});

cargarVersiones();
