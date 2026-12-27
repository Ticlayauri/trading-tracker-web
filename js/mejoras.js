// Campos nuevos, botón Vender, código de compra, nombres de fotos y CSV
const $id = id => document.getElementById(id);
const EXTRA = [['strike', 'Strike', 'number'], ['vencimiento', 'Vencimiento', 'date'],
    ['comision', 'Comisión total', 'number'], ['precioAccion', 'Precio de la acción al comprar', 'number']];

for (const [form, pre] of [['new', 'newOperation'], ['edit', 'operation']]) {
    const ancla = $id(pre + 'BuyPrice');
    if (ancla) ancla.parentElement.insertAdjacentHTML('afterend', EXTRA.map(([k, t, tipo]) =>
        `<div class="form-group"><label>${t}</label><input type="${tipo}" step="0.01" id="${form}_${k}"></div>`).join(''));
    if ($id(pre + 'BuyTime')) $id(pre + 'BuyTime').required = true;
}

function camposExtra(form) {
    return Object.fromEntries(EXTRA.map(([k, , tipo]) => {
        const v = $id(`${form}_${k}`)?.value || '';
        return [k, v === '' ? null : tipo === 'number' ? Number(v) : v];
    }));
}

const llenarOriginal = populateOperationForm;
populateOperationForm = function (op) {
    llenarOriginal(op);
    EXTRA.forEach(([k]) => { if ($id('edit_' + k)) $id('edit_' + k).value = op[k] ?? ''; });
};

const limpio = s => String(s || '').replace(/[^A-Za-z0-9]/g, '');
function nuevoCodigo(fecha, accion, tipo) {
    const azar = Math.random().toString(36).slice(2, 5);
    return `${limpio(fecha)}-${limpio(accion)}-${tipo}-${azar}`.toUpperCase();
}
// Las compras antiguas usan el final de su ID, así el código no cambia
const codigoDe = op => op.codigo ||
    `${limpio(op.fechaCompra)}-${limpio(op.accion)}-${op.tipoOpcion}-${String(op.id).slice(-3)}`.toUpperCase();

// Reduce las fotos grandes (máx. 1600 px) antes de subirlas y les pone el código
async function nombrarFoto(file, op, n) {
    let blob = file, ext = (file.name.match(/\.\w+$/) || ['.png'])[0];
    try {
        const img = await createImageBitmap(file);
        const escala = 1600 / Math.max(img.width, img.height);
        if (escala < 1 && file.type !== 'image/gif') {
            const c = Object.assign(document.createElement('canvas'), { width: img.width * escala, height: img.height * escala });
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
            ext = '.jpg';
        }
    } catch (e) { console.warn('No se pudo reducir la imagen', e); }
    return new File([blob], `${codigoDe(op)}_${n}${ext}`, { type: blob.type });
}

function armarOpciones(lista, compra) {
    return lista.map((o, i) => {
        const vendida = o.sellPrice !== null;
        return { ...o, id: Date.now() + '-' + i + Math.random().toString(36).slice(2, 7),
            status: vendida ? 'Vendida' : 'Comprada',
            profitPercentage: vendida && compra > 0 ? (o.sellPrice - compra) / compra * 100 : null };
    });
}

const pendientesDe = op => (op.opciones || []).filter(o => o.status !== 'Vendida');

const botonesOriginal = createRowActions;
createRowActions = function (op, option = null) {
    const n = pendientesDe(op).length;
    return botonesOriginal(op, option) +
        `<button class="btn btn-primary" title="${codigoDe(op)}" ${op.bloqueada || !n ? 'disabled style="opacity:.4"' : ''}
          onclick="abrirVenta('${op.id}')">Vender (${n} de ${(op.opciones || []).length})</button>
         <small>${codigoDe(op)}</small>`;
};

function abrirVenta(id) {
    const op = appState.operations.find(o => o.id === id);
    const libres = pendientesDe(op);
    const ahora = new Date();
    const d = document.createElement('dialog');
    d.className = 'modal-content small venta';
    d.innerHTML = `<form method="dialog"><h3>Vender ${codigoDe(op)}</h3>
      <div class="form-group"><label>Cantidad</label><input name="n" type="number" min="1" max="${libres.length}" value="1" required></div>
      <div class="form-group"><label>Precio</label><input name="precio" type="number" min="0" step="0.01" required></div>
      <div class="form-group"><label>Fecha</label><input name="fecha" type="date" value="${formatDateKey(ahora)}" required></div>
      <div class="form-group"><label>Hora</label><input name="hora" type="time" value="${ahora.toTimeString().slice(0, 5)}" required></div>
      <div class="form-group"><label>Motivo</label><select name="motivo">${opcionesMotivo()}</select><input name="nuevo" placeholder="Escribe el motivo" maxlength="80" hidden><div class="chips"></div></div>
      <button class="btn btn-primary" value="ok">Vender</button> <button class="btn btn-secondary" value="no" formnovalidate>Cancelar</button></form>`;
    document.body.appendChild(d);
    prepararMotivos(d.querySelector('form').elements, d.querySelector('.chips'));
    d.onclose = async () => {
        const f = d.querySelector('form').elements;
        if (d.returnValue === 'ok') {
            const precio = Number(f.precio.value);
            let motivo = f.motivo.value;
            if (!FIJOS.includes(motivo)) {
                if (motivo === NUEVO) motivo = f.nuevo.value.trim() || 'Otro';
                // El último usado queda primero; si ya existe (sin importar mayúsculas) se reutiliza
                const igual = [...FIJOS, ...misMotivos()].find(m => m.toLowerCase() === motivo.toLowerCase());
                if (igual) motivo = igual;
                if (!FIJOS.includes(motivo) && motivo !== 'Otro') await guardarMotivos([motivo, ...misMotivos().filter(m => m !== motivo)]);
            }
            const ids = new Set(libres.slice(0, Number(f.n.value)).map(o => o.id));
            const opciones = op.opciones.map(o => !ids.has(o.id) ? o : { ...o, status: 'Vendida', sellPrice: precio,
                sellDate: f.fecha.value, sellTime: f.hora.value, motivoSalida: motivo,
                profitPercentage: op.precioCompra > 0 ? (precio - op.precioCompra) / op.precioCompra * 100 : null });
            await apiFetch(`/api/operations/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ opciones, estado: opciones.every(o => o.status === 'Vendida') ? 'CERRADA' : 'ABIERTA' }) });
            await loadAllData();
            updateOperationsDisplay();
        }
        d.remove();
    };
    d.showModal();
}

function filasVentas(ops) {
    const filas = [];
    for (const op of ops) {
        const grupos = new Map();
        for (const o of op.opciones || []) {
            const vendida = o.status === 'Vendida';
            const clave = vendida ? JSON.stringify([o.sellDate, o.sellTime, o.sellPrice, o.motivoSalida]) : 'abierta';
            if (!grupos.has(clave)) grupos.set(clave, { o, vendida, n: 0 });
            grupos.get(clave).n++;
        }
        let venta = 0;
        [...grupos.values()].sort((a, b) => b.vendida - a.vendida ||
            `${a.o.sellDate}${a.o.sellTime}`.localeCompare(`${b.o.sellDate}${b.o.sellTime}`)
        ).forEach(({ o, vendida, n }) => {
            const g = vendida ? o.profitPercentage : null;
            filas.push({
                compra_id: codigoDe(op), accion: op.accion, tipo: op.tipoOpcion,
                estrategia: op.estrategia?.nombre, strike: op.strike, vencimiento: op.vencimiento,
                comision: op.comision, precio_accion: op.precioAccion,
                fecha_compra: op.fechaCompra, hora_compra: op.horaCompra,
                cant_comprada: op.opciones.length, precio_compra: op.precioCompra,
                venta_n: vendida ? ++venta : null, cant_vendida: vendida ? n : null,
                cant_pendiente: vendida ? null : n,
                fecha_venta: vendida ? o.sellDate : null, hora_venta: vendida ? o.sellTime : null,
                precio_venta: vendida ? o.sellPrice : null, motivo_salida: vendida ? o.motivoSalida : null,
                ganancia_pct: g,
                dias: vendida && o.sellDate ? (Date.parse(o.sellDate) - Date.parse(op.fechaCompra)) / 864e5 : null,
                dia_semana: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(op.fechaCompra + 'T12:00').getDay()],
                resultado: !vendida ? 'abierta' : g > 0 ? 'ganancia' : g < 0 ? 'pérdida' : 'neutro',
                n_fotos: (op.images || []).length, comentario: op.comentario
            });
        });
    }
    return filas;
}

function exportarCSV() {
    const filas = filasVentas(appState.operations);
    if (!filas.length) return alert('No hay compras para exportar');
    const celda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [Object.keys(filas[0]), ...filas.map(Object.values)].map(f => f.map(celda).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `operaciones-${formatDateKey(new Date())}.csv`;
    a.click();
}

const botonCSV = Object.assign(document.createElement('button'), { className: 'btn btn-primary', textContent: '📊 Exportar CSV (R Studio)', onclick: exportarCSV });
const seccion = document.createElement('div');
seccion.className = 'export-section';
seccion.innerHTML = '<h3>📊 Datos y fotos</h3>';
const botonFotos = Object.assign(document.createElement('button'), { className: 'btn btn-secondary', textContent: '🖼️ Renombrar fotos antiguas', onclick: renombrarAntiguas });
seccion.append(botonCSV, ' ', botonFotos);
document.querySelector('#panelExport .export-options')?.prepend(seccion);

async function renombrarAntiguas() {
    if (TrackerAPI.mode !== 'cloud') return alert('Solo disponible en la versión web');
    if (!confirm('¿Renombrar en Drive las fotos con el código de cada compra?')) return;
    botonFotos.disabled = true;
    let ok = 0, fallos = 0;
    for (const op of appState.operations) {
        for (const [i, id] of (op.images || []).entries()) {
            botonFotos.textContent = `Renombrando… ${ok + fallos + 1}`;
            try { await TrackerAPI.renombrarFoto(id, `${codigoDe(op)}_${i + 1}`); ok++; }
            catch (e) { console.warn(e); fallos++; }
        }
        // Fija el código para que no cambie si luego se edita la compra
        if (!op.codigo) await apiFetch(`/api/operations/${op.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ codigo: codigoDe(op), bloqueada: !!op.bloqueada, colorMarca: op.colorMarca }) });
    }
    await loadAllData();
    botonFotos.disabled = false;
    botonFotos.textContent = '🖼️ Renombrar fotos antiguas';
    alert(`Fotos renombradas: ${ok}. Fallos: ${fallos}.`);
}

// Miniaturas pequeñas en las vistas previas; el visor usa la imagen grande
const visorOriginal = openImageViewer;
openImageViewer = (src, sources) => visorOriginal(src.replace('sz=w400', 'sz=w1600'),
    sources && Array.from(sources, s => s.replace('sz=w400', 'sz=w1600')));
// Vuelve a dibujar la lista para mostrar los botones nuevos, una vez cargados los datos
const esperar = setInterval(() => { if (appState.operations?.length) { clearInterval(esperar); updateOperationsDisplay(); } }, 500);

// ---------- Motivos personalizados ----------
var FIJOS = ['Objetivo', 'Stop loss', 'Vencimiento'];
var NUEVO = '__nuevo';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function misMotivos() { return appState.preferences?.motivos || []; }
async function guardarMotivos(motivos) {
    const res = await apiFetch('/api/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivos }) });
    if (res.ok) appState.preferences = { ...appState.preferences, motivos };
}
function opcionesMotivo() {
    return [...FIJOS, ...misMotivos()].map(m => `<option>${esc(m)}</option>`).join('') + `<option value="${NUEVO}">Otro (nuevo)…</option>`;
}
function prepararMotivos(f, chips) {
    f.motivo.onchange = () => {
        const otro = f.motivo.value === NUEVO;
        f.nuevo.hidden = !otro;
        f.nuevo.required = otro;
    };
    const pintar = () => {
        chips.innerHTML = '';
        misMotivos().forEach(m => {
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: `${m} ✕` });
            b.onclick = async () => {
                if (!confirm(`¿Quitar "${m}" de la lista?`)) return;
                await guardarMotivos(misMotivos().filter(x => x !== m));
                f.motivo.innerHTML = opcionesMotivo();
                f.motivo.onchange();
                pintar();
            };
            chips.appendChild(b);
        });
    };
    pintar();
}

// Corregir el motivo de ventas ya registradas desde la edición de la compra
const llenarConExtras = populateOperationForm;
populateOperationForm = function (op) {
    llenarConExtras(op);
    $id('motivosEdit')?.remove();
    const vendidas = (op.opciones || []).filter(o => o.status === 'Vendida');
    if (!vendidas.length) return;
    const caja = document.createElement('div');
    caja.id = 'motivosEdit';
    caja.dataset.op = op.id;
    caja.innerHTML = vendidas.map((o, i) => {
        const lista = [...new Set(['', ...FIJOS, ...misMotivos(), o.motivoSalida || ''])];
        return `<div class="form-group"><label>Motivo de salida, opción vendida ${i + 1} ($${esc(o.sellPrice)})</label><select data-id="${esc(o.id)}">` +
            lista.map(m => `<option value="${esc(m)}" ${m === (o.motivoSalida || '') ? 'selected' : ''}>${esc(m) || 'Sin motivo'}</option>`).join('') + '</select></div>';
    }).join('');
    $id('edit_precioAccion')?.parentElement.after(caja);
};
const extrasBase = camposExtra;
camposExtra = function (form) {
    const datos = extrasBase(form), caja = $id('motivosEdit');
    if (form !== 'edit' || !caja) return datos;
    const op = appState.operations.find(o => String(o.id) === caja.dataset.op);
    const nuevos = new Map([...caja.querySelectorAll('select')].map(s => [s.dataset.id, s.value]));
    if (op) datos.opciones = op.opciones.map(o => nuevos.has(String(o.id)) ? { ...o, motivoSalida: nuevos.get(String(o.id)) } : o);
    return datos;
};

// ---------- Gráfico de evolución del capital ----------
const lienzo = $id('capitalEvolutionChart');
if (lienzo) {
    const marco = document.createElement('div');
    marco.style.cssText = 'position:relative;height:350px;max-height:60vh';
    lienzo.before(marco);
    marco.appendChild(lienzo);
}
function ajustarGrafico() {
    const g = chartInstances.capitalEvolution;
    if (!g) return;
    const css = getComputedStyle(document.documentElement);
    const texto = css.getPropertyValue('--text-color').trim(), linea = css.getPropertyValue('--border-color').trim();
    g.options.maintainAspectRatio = false;
    g.options.plugins.legend.labels.color = texto;
    for (const eje of Object.values(g.options.scales)) { eje.ticks.color = texto; eje.grid.color = linea; }
    g.update();
    g.resize();
}
const graficoOriginal = updateCapitalEvolutionChart;
updateCapitalEvolutionChart = async function (...args) { await graficoOriginal(...args); ajustarGrafico(); };
new MutationObserver(ajustarGrafico).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

// ---------- Exportaciones ----------
const hoy = () => formatDateKey(new Date());
function datosOperaciones() {
    const desde = $id('exportDateFrom').value, hasta = $id('exportDateTo').value, orden = $id('exportOperationsSort').value;
    const ops = sortOperations(appState.operations.filter(o => (!desde || o.fechaCompra >= desde) && (!hasta || o.fechaCompra <= hasta)), orden);
    const filas = filasVentas(ops);
    if ($id('exportOperationsView').value === 'ungrouped') {
        if (orden.startsWith('profit')) filas.sort((a, b) => ((a.ganancia_pct ?? -Infinity) - (b.ganancia_pct ?? -Infinity)) * (orden.endsWith('asc') ? 1 : -1));
        return filas;
    }
    return ops.map(op => {
        const propias = filas.filter(f => f.compra_id === codigoDe(op));
        const ventas = propias.filter(f => f.venta_n);
        const n = ventas.reduce((s, f) => s + f.cant_vendida, 0);
        const prom = k => n ? +(ventas.reduce((s, f) => s + f[k] * f.cant_vendida, 0) / n).toFixed(2) : null;
        return { compra_id: codigoDe(op), accion: op.accion, tipo: op.tipoOpcion, estrategia: op.estrategia?.nombre,
            fecha_compra: op.fechaCompra, precio_compra: op.precioCompra, cant_comprada: (op.opciones || []).length,
            cant_vendida: n, precio_venta_promedio: prom('precio_venta'), ganancia_pct_promedio: prom('ganancia_pct'),
            ultima_venta: ventas.map(f => f.fecha_venta).sort().pop() };
    });
}
exportOperationsExcel = async function () {
    const filas = datosOperaciones();
    if (!filas.length) return alert('No hay datos para exportar');
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas), 'Operaciones');
    XLSX.writeFile(libro, `operaciones-${hoy()}.xlsx`);
};
exportOperationsPDF = async function () {
    const filas = datosOperaciones();
    if (!filas.length) return alert('No hay datos para exportar');
    const doc = new window.jspdf.jsPDF();
    doc.setFontSize(16);
    doc.text('Operaciones de Trading', 14, 18);
    doc.setFontSize(9);
    let y = 28;
    for (const f of filas) {
        const texto = Object.entries(f).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' | ');
        const lineas = doc.splitTextToSize(texto, 180);
        if (y + lineas.length * 4 > 285) { doc.addPage(); y = 18; }
        doc.text(lineas, 14, y);
        y += lineas.length * 4 + 4;
    }
    doc.save(`operaciones-${hoy()}.pdf`);
};
const statsExcelOriginal = exportStatsExcel;
const refrescarStats = async () => { statisticsData = await (await apiFetch('/api/statistics')).json(); };
exportStatsExcel = async function () { await refrescarStats(); await statsExcelOriginal(); };
exportStatsPDF = async function () {
    await refrescarStats();
    const s = statisticsData, tipo = $id('exportStatsChartType').value, doc = new window.jspdf.jsPDF();
    doc.setFontSize(16);
    doc.text('Estadísticas de Trading', 14, 18);
    doc.setFontSize(10);
    doc.text([`Total de opciones: ${s.totalOptions}`, `Vendidas: ${s.soldOptions}`, `Con ganancia: ${s.profitableOptions}`, `Con pérdida: ${s.lossOptions}`], 14, 28);
    // El circular reparte cantidades; barras y líneas muestran la ganancia promedio por acción
    const pie = tipo === 'pie';
    const c = Object.assign(document.createElement('canvas'), { width: 900, height: 450 });
    const g = new Chart(c, { type: tipo,
        data: { labels: pie ? ['Con ganancia', 'Con pérdida', 'Otras'] : s.byAction.map(a => a.accion || a.action),
            datasets: [{ label: pie ? 'Opciones' : 'Ganancia promedio %',
                data: pie ? [s.profitableOptions, s.lossOptions, s.totalOptions - s.profitableOptions - s.lossOptions] : s.byAction.map(a => a.averageProfit),
                backgroundColor: pie ? ['#2ecc71', '#e74c3c', '#95a5a6'] : '#3498db' }] },
        options: { responsive: false, animation: false } });
    doc.addImage(c.toDataURL('image/png'), 'PNG', 14, 55, 180, 90);
    g.destroy();
    let y = 155;
    for (const a of s.byAction) {
        if (y > 285) { doc.addPage(); y = 18; }
        doc.text(`${a.accion || a.action}: ${a.averageProfit.toFixed(2)}% (${a.count} opciones)`, 14, y);
        y += 6;
    }
    doc.save(`estadisticas-${hoy()}.pdf`);
};
