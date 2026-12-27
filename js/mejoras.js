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

function nombrarFoto(file, op, n) {
    const ext = (file.name.match(/\.\w+$/) || ['.png'])[0];
    return new File([file], `${codigoDe(op)}_${n}${ext}`, { type: file.type });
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
    d.innerHTML = `<form method="dialog"><h3>Vender ${codigoDe(op)}</h3>
      <p><label>Cantidad <input name="n" type="number" min="1" max="${libres.length}" value="1" required></label></p>
      <p><label>Precio <input name="precio" type="number" min="0" step="0.01" required></label></p>
      <p><label>Fecha <input name="fecha" type="date" value="${formatDateKey(ahora)}" required></label></p>
      <p><label>Hora <input name="hora" type="time" value="${ahora.toTimeString().slice(0, 5)}" required></label></p>
      <p><label>Motivo <select name="motivo"><option>Objetivo</option><option>Stop loss</option><option>Vencimiento</option><option>Otro</option></select></label></p>
      <button value="ok">Vender</button> <button value="no" formnovalidate>Cancelar</button></form>`;
    document.body.appendChild(d);
    d.onclose = async () => {
        const f = d.querySelector('form').elements;
        if (d.returnValue === 'ok') {
            for (const o of libres.slice(0, Number(f.n.value))) {
                const res = await apiFetch(`/api/operations/${id}/options/${o.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sellPrice: Number(f.precio.value), sellDate: f.fecha.value,
                        sellTime: f.hora.value, motivoSalida: f.motivo.value })
                });
                if (!res.ok) break;
            }
            await loadAllData();
            updateOperationsDisplay();
        }
        d.remove();
    };
    d.showModal();
}

function exportarCSV() {
    const filas = [];
    for (const op of appState.operations) {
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
    if (!filas.length) return alert('No hay compras para exportar');
    const celda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [Object.keys(filas[0]), ...filas.map(Object.values)].map(f => f.map(celda).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `operaciones-${formatDateKey(new Date())}.csv`;
    a.click();
}

const botonCSV = Object.assign(document.createElement('button'), { className: 'btn btn-primary', textContent: '📊 Exportar CSV (R Studio)', onclick: exportarCSV });
document.querySelector('#panelExport .export-options')?.prepend(botonCSV);
// Vuelve a dibujar la lista para mostrar los botones nuevos, una vez cargados los datos
const esperar = setInterval(() => { if (appState.operations?.length) { clearInterval(esperar); updateOperationsDisplay(); } }, 500);
