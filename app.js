/* Informes de visita · #Okservice.es · v0.1.1
   Todo se guarda en el móvil (IndexedDB). Sin cuentas ni servidor. */
'use strict';

const VERSION = '0.1.1';
const CODIGOS = [
  ['TC2', 'enchufe schuko'], ['C2', 'conmutador'], ['X2', 'cruce'], ['I1', 'interruptor'], ['I2', 'interruptor doble'],
  ['TP2', 'tapa'], ['IB', 'bipolar'], ['PL', 'punto de luz'], ['TV', 'toma TV'], ['RJ45', 'toma datos'],
  ['CUADRO', 'cuadro eléctrico'], ['TERMO', 'termo / calentador'], ['AA', 'aire acond.'], ['CONTADOR', 'contador / CPM'], ['OTRO', 'otro']
];
const MARCOS = [['', 'sin marco'], ['2', 'simple'], ['2+2', 'doble'], ['2+2+2', 'triple']];
const ESTANCIAS_RAPIDAS = ['Entrada', 'Salón', 'Cocina', 'Baño', 'Dormitorio 1', 'Dormitorio 2', 'Dormitorio 3', 'Pasillo', 'Terraza', 'Garaje', 'Cuadro general', 'Contador', 'Exterior'];
const TIPOS = ['Presupuesto', 'Avería', 'Boletín / CIE', 'Nuevo suministro', 'Otro'];

// ---------- almacenamiento ----------
let db;
function abrirDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('informes-ok', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('visitas', { keyPath: 'id' });
      d.createObjectStore('fotos', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const s = t.store = t.objectStore(store);
    const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error);
  });
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const getAll = s => tx(s, 'readonly', st => st.getAll());
const put = (s, o) => tx(s, 'readwrite', st => st.put(o));
const get = (s, k) => tx(s, 'readonly', st => st.get(k));
const del = (s, k) => tx(s, 'readwrite', st => st.delete(k));

// ---------- estado ----------
let visitas = [];
let visita = null;      // visita abierta
let estancia = null;    // estancia abierta
const urls = new Map(); // id foto -> objectURL

const $ = s => document.querySelector(s);
const main = $('#main'), bar = $('#bar'), titulo = $('#titulo'), back = $('#back');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = d => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

async function guardar() { visita.actualizada = Date.now(); await put('visitas', visita); }
function nFotos(v) { return v.estancias.reduce((a, e) => a + e.fotos.length, 0); }
async function urlFoto(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await get('fotos', id); if (!f) return '';
  const u = URL.createObjectURL(f.blob); urls.set(id, u); return u;
}

// ---------- pantallas ----------
function pantalla(t, atras, html, barHtml) {
  titulo.textContent = t; back.classList.toggle('hidden', !atras); back.onclick = atras || null;
  main.innerHTML = html; bar.innerHTML = barHtml || ''; window.scrollTo(0, 0);
}

async function verLista() {
  visita = estancia = null;
  visitas = (await getAll('visitas')).sort((a, b) => b.actualizada - a.actualizada);
  const lista = visitas.length ? visitas.map(v => `
    <div class="est" data-id="${v.id}">
      <div class="th">📋</div>
      <div class="t"><b>${esc(v.cliente || 'Sin nombre')}</b><span class="muted">${esc(v.direccion || '')} · ${fecha(v.fecha)} · ${esc(v.tipo)}</span></div>
      <div class="n">${nFotos(v)}</div>
    </div>`).join('') : `<div class="vacio"><b>📷</b>Ninguna visita todavía.<br>Pulsa «Nueva visita» y empieza por el cuadro.</div>`;
  pantalla('Informes de visita', null, `
    ${instalarAviso()}
    ${lista}
    <p class="muted" style="text-align:center;margin-top:20px">v${VERSION} · Los datos se guardan solo en este móvil.</p>`,
    `<button class="btn" id="nueva">＋ Nueva visita</button>`);
  $('#nueva').onclick = nuevaVisita;
  main.querySelectorAll('.est[data-id]').forEach(el => el.onclick = () => abrirVisita(el.dataset.id));
}

function instalarAviso() {
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) return '';
  return `<div class="inst"><b>Instálala:</b> en Chrome, menú ⋮ → «Añadir a pantalla de inicio». Así se abre como una app y funciona sin cobertura.</div>`;
}

function nuevaVisita() {
  pantalla('Nueva visita', verLista, `
    <div class="card">
      <label>Cliente</label><input id="f-cliente" placeholder="Nombre o comunidad" autocomplete="off">
      <label>Dirección</label><input id="f-dir" placeholder="Calle, nº, piso · municipio" autocomplete="off">
      <label>Teléfono</label><input id="f-tel" type="tel" placeholder="6xx xx xx xx">
      <label>Tipo de visita</label>
      <div class="chips" id="f-tipos">${TIPOS.map((t, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-v="${t}">${t}</button>`).join('')}</div>
      <label>Notas generales</label><textarea id="f-notas" placeholder="Potencia contratada, año de la casa, qué pide el cliente…"></textarea>
    </div>`,
    `<button class="btn" id="crear">Empezar visita</button>`);
  chips('#f-tipos');
  $('#crear').onclick = async () => {
    const cliente = $('#f-cliente').value.trim();
    if (!cliente) { toast('Pon al menos el nombre del cliente'); return; }
    visita = { id: uid(), cliente, direccion: $('#f-dir').value.trim(), telefono: $('#f-tel').value.trim(),
      tipo: main.querySelector('#f-tipos .chip.on').dataset.v, notas: $('#f-notas').value.trim(),
      fecha: Date.now(), actualizada: Date.now(), estancias: [] };
    await guardar(); verVisita();
  };
}

function chips(sel, multi) {
  main.querySelectorAll(sel + ' .chip').forEach(c => c.onclick = () => {
    if (!multi) main.querySelectorAll(sel + ' .chip').forEach(x => x.classList.remove('on'));
    c.classList.toggle('on', multi ? !c.classList.contains('on') : true);
  });
}

async function abrirVisita(id) { visita = await get('visitas', id); verVisita(); }

async function verVisita() {
  estancia = null;
  const ests = await Promise.all(visita.estancias.map(async e => {
    const u = e.fotos.length ? await urlFoto(e.fotos[0].id) : '';
    return `<div class="est" data-id="${e.id}">
      ${u ? `<img class="th" src="${u}" alt="">` : `<div class="th">🚪</div>`}
      <div class="t"><b>${esc(e.nombre)}</b><span class="muted">${resumenEstancia(e) || 'sin fotos'}</span></div>
      <div class="n">${e.fotos.length}</div></div>`;
  }));
  pantalla(visita.cliente, verLista, `
    <div class="card">
      <h3>${esc(visita.cliente)}</h3>
      <div class="muted">${esc(visita.direccion || 'sin dirección')} · ${esc(visita.telefono || 'sin teléfono')}</div>
      <div class="muted">${esc(visita.tipo)} · ${fecha(visita.fecha)} · ${nFotos(visita)} fotos</div>
      <div class="row" style="margin-top:10px"><button class="btn sec peq" id="editar">Editar datos</button><button class="btn rojo peq" id="borrar">Borrar visita</button></div>
    </div>
    <label>Estancias</label>
    ${ests.join('') || '<p class="muted" style="margin-bottom:12px">Añade la primera estancia. Consejo: empieza por «Cuadro general».</p>'}
    <div class="chips" id="rapidas">${ESTANCIAS_RAPIDAS.map(n => `<button class="chip" data-n="${n}">＋ ${n}</button>`).join('')}<button class="chip" data-n="">＋ Otra…</button></div>`,
    `<button class="btn sec" id="resumen">Resumen y PDF</button>`);
  main.querySelectorAll('.est[data-id]').forEach(el => el.onclick = () => abrirEstancia(el.dataset.id));
  main.querySelectorAll('#rapidas .chip').forEach(c => c.onclick = async () => {
    let n = c.dataset.n; if (!n) { n = prompt('Nombre de la estancia'); if (!n) return; n = n.trim(); }
    const rep = visita.estancias.filter(e => e.nombre.replace(/ \(\d+\)$/, '') === n).length;
    const e = { id: uid(), nombre: rep ? `${n} (${rep + 1})` : n, fotos: [] };
    visita.estancias.push(e); await guardar(); abrirEstancia(e.id);
  });
  $('#resumen').onclick = verResumen;
  $('#editar').onclick = editarVisita;
  $('#borrar').onclick = async () => {
    if (!confirm(`¿Borrar la visita de ${visita.cliente} con sus ${nFotos(visita)} fotos? No se puede deshacer.`)) return;
    for (const e of visita.estancias) for (const f of e.fotos) await del('fotos', f.id);
    await del('visitas', visita.id); toast('Visita borrada'); verLista();
  };
}

function editarVisita() {
  pantalla('Datos de la visita', verVisita, `
    <div class="card">
      <label>Cliente</label><input id="f-cliente" value="${esc(visita.cliente)}">
      <label>Dirección</label><input id="f-dir" value="${esc(visita.direccion)}">
      <label>Teléfono</label><input id="f-tel" type="tel" value="${esc(visita.telefono)}">
      <label>Tipo de visita</label>
      <div class="chips" id="f-tipos">${TIPOS.map(t => `<button class="chip ${t === visita.tipo ? 'on' : ''}" data-v="${t}">${t}</button>`).join('')}</div>
      <label>Notas generales</label><textarea id="f-notas">${esc(visita.notas)}</textarea>
    </div>`, `<button class="btn" id="ok">Guardar</button>`);
  chips('#f-tipos');
  $('#ok').onclick = async () => {
    visita.cliente = $('#f-cliente').value.trim() || visita.cliente; visita.direccion = $('#f-dir').value.trim();
    visita.telefono = $('#f-tel').value.trim(); visita.tipo = main.querySelector('#f-tipos .chip.on').dataset.v; visita.notas = $('#f-notas').value.trim();
    await guardar(); verVisita();
  };
}

function resumenEstancia(e) {
  const c = {}; e.fotos.forEach(f => { if (f.codigo) c[f.codigo] = (c[f.codigo] || 0) + (f.cantidad || 1); });
  return Object.entries(c).map(([k, v]) => `${k}×${v}`).join(' · ');
}

async function abrirEstancia(id) { estancia = visita.estancias.find(e => e.id === id); verEstancia(); }

async function verEstancia() {
  const fotos = await Promise.all(estancia.fotos.map(async (f, i) => `
    <div class="foto" data-i="${i}">
      <img src="${await urlFoto(f.id)}" alt="">
      <div class="b">
        <div class="chips cod">${CODIGOS.map(([k, d]) => `<button class="chip ${f.codigo === k ? 'on' : ''}" data-v="${k}">${k} <small>${d}</small></button>`).join('')}</div>
        <div class="row" style="margin-top:10px">
          <div class="cant"><button data-d="-1" aria-label="Uno menos">−</button><span>${f.cantidad || 1}</span><button data-d="1" aria-label="Uno más">＋</button></div>
          <select class="marco">${MARCOS.map(([k, d]) => `<option value="${k}" ${f.marco === k ? 'selected' : ''}>${d}${k ? ' (' + k + ')' : ''}</option>`).join('')}</select>
        </div>
        <input class="nota" placeholder="Nota (p. ej. «mover 20 cm», «sin tierra», «cambiar por LED»)" value="${esc(f.nota)}" style="margin-top:10px">
        <div class="row" style="margin-top:10px"><span class="muted">Foto ${i + 1} de ${estancia.fotos.length}</span><button class="btn rojo peq" data-del="${i}" style="flex:0 0 auto">Quitar</button></div>
      </div>
    </div>`));
  pantalla(estancia.nombre, verVisita, `
    <div class="row" style="margin-bottom:12px"><button class="btn sec peq" id="renombrar">Renombrar</button><button class="btn rojo peq" id="borrar-est">Borrar estancia</button></div>
    ${fotos.join('') || '<div class="vacio"><b>📷</b>Haz la primera foto de esta estancia.<br>Luego marca qué es (TC2, C2, X2…), cuántos y una nota.</div>'}`,
    `<button class="btn" id="foto">📷 Hacer foto</button>`);
  $('#foto').onclick = () => $('#cam').click();
  $('#renombrar').onclick = async () => { const n = prompt('Nombre de la estancia', estancia.nombre); if (n && n.trim()) { estancia.nombre = n.trim(); await guardar(); verEstancia(); } };
  $('#borrar-est').onclick = async () => {
    if (!confirm(`¿Borrar «${estancia.nombre}» y sus ${estancia.fotos.length} fotos?`)) return;
    for (const f of estancia.fotos) await del('fotos', f.id);
    visita.estancias = visita.estancias.filter(e => e !== estancia); await guardar(); verVisita();
  };
  main.querySelectorAll('.foto').forEach(card => {
    const f = estancia.fotos[+card.dataset.i];
    card.querySelectorAll('.cod .chip').forEach(c => c.onclick = async () => {
      card.querySelectorAll('.cod .chip').forEach(x => x.classList.remove('on')); c.classList.add('on'); f.codigo = c.dataset.v; await guardar();
    });
    card.querySelectorAll('.cant button').forEach(b => b.onclick = async () => {
      f.cantidad = Math.max(1, (f.cantidad || 1) + (+b.dataset.d)); card.querySelector('.cant span').textContent = f.cantidad; await guardar();
    });
    card.querySelector('.marco').onchange = async ev => { f.marco = ev.target.value; await guardar(); };
    card.querySelector('.nota').onchange = async ev => { f.nota = ev.target.value.trim(); await guardar(); };
    card.querySelector('[data-del]').onclick = async () => {
      if (!confirm('¿Quitar esta foto?')) return;
      await del('fotos', f.id); estancia.fotos = estancia.fotos.filter(x => x !== f); await guardar(); verEstancia();
    };
  });
}

// cámara: reduce a 1600 px y guarda como JPEG
$('#cam').addEventListener('change', async ev => {
  const files = [...ev.target.files]; ev.target.value = '';
  if (!files.length || !estancia) return;
  toast(`Guardando ${files.length} foto${files.length > 1 ? 's' : ''}…`);
  for (const file of files) {
    try {
      const blob = await reducir(file, 1600, 0.82);
      const id = uid(); await put('fotos', { id, visitaId: visita.id, blob, ts: Date.now() });
      estancia.fotos.push({ id, codigo: '', cantidad: 1, marco: '', nota: '', ts: Date.now() });
    } catch (e) { console.error(e); toast('No pude guardar una foto'); }
  }
  await guardar(); verEstancia();
  setTimeout(() => { const last = main.querySelector('.foto:last-of-type'); last && last.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
});

function reducir(file, max, q) {
  return new Promise((res, rej) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('toBlob')), 'image/jpeg', q);
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('imagen')); };
    img.src = u;
  });
}

// ---------- resumen, PDF y JSON ----------
function totales(v) {
  const t = {}; v.estancias.forEach(e => e.fotos.forEach(f => { if (f.codigo) t[f.codigo] = (t[f.codigo] || 0) + (f.cantidad || 1); }));
  return t;
}
function datosJSON(v) {
  return {
    app: 'okservice-informes', version: VERSION, generado: new Date().toISOString(),
    visita: { id: v.id, cliente: v.cliente, direccion: v.direccion, telefono: v.telefono, tipo: v.tipo, notas: v.notas, fecha: new Date(v.fecha).toISOString() },
    estancias: v.estancias.map(e => ({ nombre: e.nombre, fotos: e.fotos.map(f => ({ codigo: f.codigo, cantidad: f.cantidad || 1, marco: f.marco, nota: f.nota })) })),
    totales: totales(v)
  };
}

async function verResumen() {
  const t = totales(visita); const filas = Object.entries(t);
  pantalla('Resumen', verVisita, `
    <div class="card"><h3>${esc(visita.cliente)}</h3><div class="muted">${esc(visita.direccion)} · ${fecha(visita.fecha)} · ${esc(visita.tipo)}</div></div>
    <div class="card res"><table><tr><th>Código</th><th>Qué es</th><th style="text-align:right">Total</th></tr>
      ${filas.map(([k, n]) => `<tr><td><b>${k}</b></td><td class="muted">${(CODIGOS.find(c => c[0] === k) || ['', ''])[1]}</td><td class="n">${n}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aún no has marcado códigos en las fotos.</td></tr>'}
      <tr><td colspan="2" class="muted">Estancias · fotos</td><td class="n">${visita.estancias.length} · ${nFotos(visita)}</td></tr></table></div>
    <div class="card">
      <button class="btn" id="pdf">📄 Generar PDF del informe</button>
      <button class="btn sec" id="json" style="margin-top:10px">Datos para presupuesto (JSON)</button>
      <p class="muted" style="margin-top:10px">El PDF lleva todas las fotos con su código y nota; el JSON es lo que lee Bender para montar el presupuesto.</p>
    </div>`, '');
  $('#pdf').onclick = async () => { $('#pdf').disabled = true; toast('Generando PDF…'); try { await exportarPDF(); } catch (e) { console.error(e); toast('Error al generar el PDF: ' + e.message); } $('#pdf').disabled = false; };
  $('#json').onclick = () => compartir([new File([JSON.stringify(datosJSON(visita), null, 2)], nombreFichero('json'), { type: 'application/json' })]);
}

const nombreFichero = ext => `informe-${(visita.cliente || 'visita').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${new Date(visita.fecha).toISOString().slice(0, 10)}.${ext}`;

async function compartir(files) {
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title: 'Informe de visita · #Okservice.es' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  files.forEach(f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); });
  toast('Descargado. Compártelo desde la carpeta de descargas.');
}

async function blobADataURL(b) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); }
async function imgDims(dataUrl) { return new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = dataUrl; }); }

async function exportarPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 15; let y = M;
  const logo = await blobADataURL(await (await fetch('logo-okservice.png')).blob());
  const pie = () => {
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p); doc.setFontSize(8); doc.setTextColor(110);
      doc.text('#Okservice.es · VILLVERG SOLUCIONES INTEGRALES S.L. · CIF B19430115 · Tel. 679 32 52 22 · okservice.es@gmail.com', M, H - 8);
      doc.text(`Página ${p} de ${n}`, W - M, H - 8, { align: 'right' });
    }
  };
  const cab = () => { doc.addImage(logo, 'PNG', M, 10, 32, 16); doc.setFontSize(9); doc.setTextColor(110); doc.text(`Informe de visita · ${visita.cliente}`, W - M, 18, { align: 'right' }); doc.setTextColor(0); };
  const salto = (h) => { if (y + h > H - 18) { doc.addPage(); cab(); y = 32; } };

  // Portada
  doc.addImage(logo, 'PNG', M, y, 48, 24); y += 34;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('INFORME DE VISITA TÉCNICA', M, y); y += 10;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(90);
  doc.text(`${visita.tipo} · ${fecha(visita.fecha)}`, M, y); y += 12; doc.setTextColor(0);
  const campo = (k, v) => { if (!v) return; doc.setFont('helvetica', 'bold'); doc.text(k, M, y); doc.setFont('helvetica', 'normal'); const l = doc.splitTextToSize(v, W - M * 2 - 35); doc.text(l, M + 35, y); y += 6 * l.length + 1; };
  doc.setFontSize(11);
  campo('Cliente', visita.cliente); campo('Dirección', visita.direccion); campo('Teléfono', visita.telefono); campo('Técnico', 'Jose Vergara · instalador habilitado'); campo('Notas', visita.notas);
  y += 6;
  const t = Object.entries(totales(visita));
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Resumen de mecanismos y elementos', M, y); y += 7;
  doc.setFontSize(10);
  doc.setFillColor(247, 243, 236); doc.rect(M, y - 4.5, W - 2 * M, 7, 'F');
  doc.text('Código', M + 2, y); doc.text('Descripción', M + 32, y); doc.text('Total', W - M - 2, y, { align: 'right' }); y += 7;
  doc.setFont('helvetica', 'normal');
  if (!t.length) { doc.text('Sin códigos marcados.', M + 2, y); y += 7; }
  t.forEach(([k, n]) => { salto(7); doc.text(k, M + 2, y); doc.text((CODIGOS.find(c => c[0] === k) || ['', ''])[1], M + 32, y); doc.text(String(n), W - M - 2, y, { align: 'right' }); doc.setDrawColor(230, 223, 212); doc.line(M, y + 2, W - M, y + 2); y += 7; });
  y += 2; doc.text(`${visita.estancias.length} estancias · ${nFotos(visita)} fotografías`, M + 2, y); y += 8;
  // Por estancia
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); salto(10); doc.text('Detalle por estancia', M, y); y += 4;
  doc.setFontSize(10); doc.setFont('helvetica', 'normal');
  visita.estancias.forEach(e => {
    salto(8); y += 5; doc.setFont('helvetica', 'bold'); doc.text(`• ${e.nombre}`, M, y); doc.setFont('helvetica', 'normal');
    const r = resumenEstancia(e); if (r) doc.text(r, M + 60, y); y += 5;
  });

  // Fotos: 2 por fila
  const colW = (W - 2 * M - 6) / 2, imgH = 62;
  for (const e of visita.estancias) {
    if (!e.fotos.length) continue;
    doc.addPage(); cab(); y = 32;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(e.nombre, M, y); y += 4;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(90); doc.text(resumenEstancia(e) || 'sin códigos', M, y + 5); doc.setTextColor(0); y += 12;
    let col = 0;
    for (let i = 0; i < e.fotos.length; i++) {
      const f = e.fotos[i]; const rec = await get('fotos', f.id); if (!rec) continue;
      const data = await blobADataURL(rec.blob); const [iw, ih] = await imgDims(data);
      if (col === 0) salto(imgH + 18);
      const x = M + col * (colW + 6);
      const k = Math.min(colW / iw, imgH / ih); const w = iw * k, h = ih * k;
      doc.setFillColor(20, 17, 15); doc.rect(x, y, colW, imgH, 'F');
      doc.addImage(data, 'JPEG', x + (colW - w) / 2, y + (imgH - h) / 2, w, h, undefined, 'FAST');
      const cap = [f.codigo ? `${f.codigo} ×${f.cantidad || 1}` : 'sin código', f.marco ? `marco ${f.marco}` : '', f.nota].filter(Boolean).join(' · ');
      doc.setFontSize(9); const lines = doc.splitTextToSize(`${i + 1}. ${cap}`, colW); doc.text(lines, x, y + imgH + 4.5);
      if (col === 1 || i === e.fotos.length - 1) { y += imgH + 6 + 4 * Math.max(2, lines.length); col = 0; } else col = 1;
    }
  }
  pie();
  const pdf = doc.output('blob');
  await compartir([new File([pdf], nombreFichero('pdf'), { type: 'application/pdf' }), new File([JSON.stringify(datosJSON(visita), null, 2)], nombreFichero('json'), { type: 'application/json' })]);
}

// ---------- arranque ----------
(async () => {
  try { db = await abrirDB(); } catch (e) { main.innerHTML = '<div class="vacio">Este navegador no permite guardar datos. Usa Chrome.</div>'; return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  verLista();
})();
