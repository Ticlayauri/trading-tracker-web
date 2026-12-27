// ========== CAPA DE DATOS: LOCAL / GOOGLE DRIVE+SHEETS ==========
// En localhost (o si el servidor local responde) usa la API /api existente.
// En cualquier otro hosting (GitHub Pages, Netlify, etc.) guarda los datos
// en un Google Sheet y las imágenes en Google Drive usando la cuenta del usuario.

(function () {
    'use strict';

    const LOCAL_URL = 'http://localhost:8080';
    const SCOPES = 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata';
    const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
    const DRIVE_API = 'https://www.googleapis.com/drive/v3';
    const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

    // Pestañas del spreadsheet: clave -> título
    const TABS = {
        operations: 'Operations',
        actions: 'Actions',
        strategies: 'Strategies',
        accountHistory: 'AccountHistory',
        withdrawals: 'Withdrawals',
        preferences: 'Preferences',
        accountBalance: 'AccountBalance'
    };

    const KEY_FN = {
        operations: r => r.id,
        actions: r => String(r),
        strategies: r => r.id,
        accountHistory: r => r.id,
        withdrawals: r => r.id,
        preferences: () => 'data',
        accountBalance: () => 'data'
    };

    const DEFAULTS = {
        preferences: { theme: 'light', customTheme: null },
        accountBalance: { currentAmount: 0, locked: false, bloqueada: false }
    };

    const state = {
        mode: null,          // 'local' | 'cloud'
        token: null,
        tokenExpiry: 0,
        sheetId: null,
        folderId: null,
        backendReady: false,
        authReadyPromise: null
    };

    // ---------- Utilidades ----------

    function jsonResponse(data, status = 200) {
        return new Response(JSON.stringify(data), {
            status,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    function errorResponse(message, status = 500) {
        return jsonResponse({ error: message }, status);
    }

    function genId() {
        return Date.now().toString() + Math.random().toString(36).substr(2, 9);
    }

    function clientId() {
        return (window.GOOGLE_CLIENT_ID && window.GOOGLE_CLIENT_ID !== 'TU_CLIENT_ID_AQUI')
            ? window.GOOGLE_CLIENT_ID
            : (localStorage.getItem('tt_client_id') || '');
    }

    // ---------- Detección de modo ----------

    async function detectMode() {
        // Permite forzar el modo con ?cloud=1 o ?local=1 en la URL
        try {
            const params = new URLSearchParams(location.search);
            if (params.has('cloud')) return 'cloud';
            if (params.has('local')) return 'local';
        } catch (e) {}
        const host = location.hostname;
        if (host === 'localhost' || host === '127.0.0.1') return 'local';
        // Probar si hay un servidor local accesible (p.ej. acceso por IP LAN)
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 2500);
            const res = await fetch('/api/preferences', { signal: ctrl.signal });
            clearTimeout(timer);
            if (res.ok) {
                const data = await res.json();
                if (data && typeof data === 'object' && 'theme' in data) return 'local';
            }
        } catch (e) { /* no hay backend local */ }
        return 'cloud';
    }

    // ---------- Autenticación Google ----------

    function loadGIS() {
        return new Promise((resolve, reject) => {
            if (window.google && google.accounts && google.accounts.oauth2) return resolve();
            const s = document.createElement('script');
            s.src = 'https://accounts.google.com/gsi/client';
            s.onload = resolve;
            s.onerror = () => reject(new Error('No se pudo cargar Google Identity Services'));
            document.head.appendChild(s);
        });
    }

    function showAuthOverlay(message) {
        let overlay = document.getElementById('googleAuthOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'googleAuthOverlay';
            overlay.className = 'auth-overlay';
            overlay.innerHTML = `
                <div class="auth-card">
                    <h2>☁️ Conectar con Google</h2>
                    <p>Tus datos se guardan en tu propio Google Drive y Google Sheets.
                       Inicia sesión con la cuenta de Google que quieres usar.</p>
                    <div id="authClientIdRow" style="display:none;margin-bottom:12px;">
                        <label style="font-size:13px;">Client ID de Google (pegar una vez):</label>
                        <input type="text" id="authClientIdInput" class="filter-select" style="width:100%;margin-top:4px;" placeholder="xxxxx.apps.googleusercontent.com">
                    </div>
                    <p id="authError" style="color:#e74c3c;font-size:13px;display:none;"></p>
                    <button id="btnGoogleLogin" class="btn btn-primary">🔐 Iniciar sesión con Google</button>
                </div>`;
            document.body.appendChild(overlay);

            document.getElementById('btnGoogleLogin').addEventListener('click', () => {
                requestToken(true).catch(() => {});
            });
            document.getElementById('authClientIdInput')?.addEventListener('change', (e) => {
                const v = e.target.value.trim();
                if (v) {
                    localStorage.setItem('tt_client_id', v);
                    document.getElementById('authClientIdRow').style.display = 'none';
                    requestToken(true);
                }
            });
        }
        if (message) {
            const err = document.getElementById('authError');
            err.textContent = message;
            err.style.display = 'block';
        }
        // Si no hay Client ID configurado, pedirlo
        if (!clientId()) {
            document.getElementById('authClientIdRow').style.display = 'block';
        }
        overlay.classList.add('open');
    }

    function hideAuthOverlay() {
        const overlay = document.getElementById('googleAuthOverlay');
        if (overlay) overlay.classList.remove('open');
    }

    function requestToken(interactive) {
        return new Promise((resolve, reject) => {
            const id = clientId();
            if (!id) {
                showAuthOverlay('Falta el Client ID de Google. Configúralo en public/js/config.js o pégalo abajo.');
                return reject(new Error('Missing Google Client ID'));
            }
            if (!window.google || !google.accounts || !google.accounts.oauth2) {
                return reject(new Error('Google Identity Services no disponible'));
            }
            const client = google.accounts.oauth2.initTokenClient({
                client_id: id,
                scope: SCOPES,
                callback: (resp) => {
                    if (resp.error) {
                        showAuthOverlay('Error de autenticación: ' + resp.error);
                        return reject(new Error(resp.error));
                    }
                    state.token = resp.access_token;
                    state.tokenExpiry = Date.now() + (resp.expires_in || 3600) * 1000 - 60000;
                    try {
                        sessionStorage.setItem('tt_token', state.token);
                        sessionStorage.setItem('tt_exp', String(state.tokenExpiry));
                        sessionStorage.setItem('tt_scopes', SCOPES);
                    } catch (e) {}
                    hideAuthOverlay();
                    const resolvers = state.authResolvers || [];
                    state.authResolvers = [];
                    resolvers.forEach(r => r());
                    resolve(resp.access_token);
                }
            });
            client.requestAccessToken(interactive ? { prompt: 'consent' } : undefined);
        });
    }

    async function ensureAuth() {
        if (state.mode !== 'cloud') return;
        // Token vigente en memoria
        if (state.token && Date.now() < state.tokenExpiry) return;
        // Restaurar token previo de la sesión (si no expiró y tiene los scopes actuales)
        try {
            if (sessionStorage.getItem('tt_scopes') !== SCOPES) {
                sessionStorage.removeItem('tt_token');
                sessionStorage.removeItem('tt_exp');
                sessionStorage.setItem('tt_scopes', SCOPES);
            }
            const t = sessionStorage.getItem('tt_token');
            const e = parseInt(sessionStorage.getItem('tt_exp') || '0', 10);
            if (t && Date.now() < e) {
                state.token = t;
                state.tokenExpiry = e;
                return;
            }
        } catch (e) {}
        // Pedir login al usuario (los navegadores bloquean popups sin gesto)
        showAuthOverlay(clientId()
            ? null
            : 'Falta el Client ID de Google. Configúralo en public/js/config.js o pégalo abajo.');
        await new Promise((resolve) => {
            (state.authResolvers = state.authResolvers || []).push(resolve);
        });
    }

    function clearToken() {
        state.token = null;
        state.tokenExpiry = 0;
        try {
            sessionStorage.removeItem('tt_token');
            sessionStorage.removeItem('tt_exp');
        } catch (e) {}
    }

    // ---------- HTTP helpers ----------

    async function gapi(method, url, body, raw = false) {
        await ensureAuth();
        const doFetch = async () => {
            const headers = { Authorization: 'Bearer ' + state.token };
            let payload = body;
            if (body && !(body instanceof FormData) && !(body instanceof Blob)) {
                headers['Content-Type'] = 'application/json';
                payload = JSON.stringify(body);
            }
            return fetch(url, { method, headers, body: payload });
        };
        let res = await doFetch();
        if (res.status === 401) {
            clearToken();
            await ensureAuth();
            res = await doFetch();
        }
        if (!res.ok && !raw) {
            let msg = 'Error de Google API (' + res.status + ')';
            try { const j = await res.json(); msg = j.error?.message || j.error || msg; } catch (e) {}
            throw new Error(msg);
        }
        return res;
    }

    // ---------- Config remota (appDataFolder de Drive) ----------
    // Permite que la misma cuenta de Google encuentre su Sheet en cualquier
    // dispositivo/navegador, sin depender del localStorage.

    const APIDATA_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
    const CONFIG_NAME = 'tracker-config.json';

    async function findAppDataConfigIds() {
        const q = encodeURIComponent(`name='${CONFIG_NAME}' and 'appDataFolder' in parents and trashed=false`);
        const res = await gapi('GET', `${DRIVE_API}/files?q=${q}&spaces=appDataFolder&fields=files(id)&pageSize=20`);
        const data = await res.json();
        return (data.files || []).map(f => f.id);
    }

    async function loadRemoteConfigs() {
        const ids = await findAppDataConfigIds();
        const configs = [];
        for (const id of ids.slice(0, 10)) {
            try {
                const res = await gapi('GET', `${DRIVE_API}/files/${id}?alt=media`);
                const cfg = await res.json();
                if (cfg && cfg.sheetId) configs.push(cfg);
            } catch (e) { /* config corrupta, ignorar */ }
        }
        return configs;
    }

    async function saveRemoteConfig() {
        const cfg = {
            sheetId: state.sheetId,
            folderId: state.folderId,
            updatedAt: new Date().toISOString()
        };
        const ids = await findAppDataConfigIds();
        if (ids.length > 0) {
            await gapi('PATCH', `${APIDATA_UPLOAD}/${ids[0]}?uploadType=media`, cfg);
            return;
        }
        const boundary = '-------cfg' + Math.random().toString(36).slice(2);
        const meta = { name: CONFIG_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };
        const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`;
        const tail = `\r\n--${boundary}--`;
        const blob = new Blob([head, JSON.stringify(cfg), tail], { type: `multipart/related; boundary=${boundary}` });
        await gapi('POST', `${APIDATA_UPLOAD}?uploadType=multipart`, blob);
    }

    // ---------- Google Sheets ----------

    async function sheetExists(sheetId) {
        try {
            const res = await gapi('GET', `${SHEETS_API}/${sheetId}`);
            return res.ok;
        } catch (e) {
            return false;
        }
    }

    async function sheetRowCount(sheetId) {
        try {
            const res = await gapi('GET',
                `${SHEETS_API}/${sheetId}/values/${encodeURIComponent(TABS.operations + '!A:B')}`);
            const data = await res.json();
            return (data.values || []).filter(r => r && r.length > 1 && r[1]).length;
        } catch (e) {
            return 0;
        }
    }

    async function ensureSpreadsheet() {
        if (state.backendReady) return;

        // Candidatos: configs remotas (appData) + ID local de este navegador
        const candidates = [];
        try {
            for (const cfg of await loadRemoteConfigs()) {
                if (cfg.sheetId && !candidates.some(c => c.sheetId === cfg.sheetId)) {
                    candidates.push(cfg);
                }
            }
        } catch (e) {
            console.warn('No se pudo leer la config remota:', e);
        }
        const localSheetId = localStorage.getItem('tt_sheet_id');
        if (localSheetId && !candidates.some(c => c.sheetId === localSheetId)) {
            candidates.push({ sheetId: localSheetId, folderId: localStorage.getItem('tt_drive_folder') });
        }

        // Atajo: si la única config coincide con la de este navegador, no hace falta verificar más
        if (candidates.length === 1 && candidates[0].folderId && candidates[0].sheetId === localSheetId) {
            state.sheetId = localSheetId;
            state.folderId = candidates[0].folderId;
            state.backendReady = true;
            return;
        }

        // Elegir el primer Sheet existente que tenga datos; si ninguno tiene, el primero válido
        let chosen = null;
        let firstValid = null;
        for (const c of candidates.slice(0, 5)) {
            if (!await sheetExists(c.sheetId)) continue;
            if (!firstValid) firstValid = c;
            if (await sheetRowCount(c.sheetId) > 0) { chosen = c; break; }
        }
        chosen = chosen || firstValid;

        if (chosen) {
            state.sheetId = chosen.sheetId;
            state.folderId = chosen.folderId || null;
            state.backendReady = true;
            localStorage.setItem('tt_sheet_id', state.sheetId);
            await ensureDriveFolder();
            await saveRemoteConfig().catch(() => {});
            return;
        }

        // Crear spreadsheet nuevo con todas las pestañas
        const createRes = await gapi('POST', SHEETS_API, {
            properties: { title: 'Trading Tracker' }
        });
        const ss = await createRes.json();
        state.sheetId = ss.spreadsheetId;
        localStorage.setItem('tt_sheet_id', state.sheetId);

        const requests = Object.values(TABS).map(title => ({
            addSheet: { properties: { title } }
        }));
        await gapi('POST', `${SHEETS_API}/${state.sheetId}:batchUpdate`, { requests });
        state.backendReady = true;
        await ensureDriveFolder();
        await saveRemoteConfig().catch(() => {});
    }

    async function ensureDriveFolder() {
        // Verificar que el folderId actual (remoto o local) siga existiendo
        const candidates = [state.folderId, localStorage.getItem('tt_drive_folder')].filter(Boolean);
        for (const candidate of candidates) {
            try {
                const res = await gapi('GET', `${DRIVE_API}/files/${candidate}?fields=id`);
                if (res.ok) {
                    state.folderId = candidate;
                    localStorage.setItem('tt_drive_folder', candidate);
                    return;
                }
            } catch (e) { /* probar siguiente */ }
        }
        state.folderId = null;
        const q = encodeURIComponent("name='TradingTracker-Images' and mimeType='application/vnd.google-apps.folder' and trashed=false");
        const listRes = await gapi('GET', `${DRIVE_API}/files?q=${q}&fields=files(id,name)&pageSize=10`);
        const list = await listRes.json();
        if (list.files && list.files.length > 0) {
            state.folderId = list.files[0].id;
        } else {
            const createRes = await gapi('POST', `${DRIVE_API}/files`, {
                name: 'TradingTracker-Images',
                mimeType: 'application/vnd.google-apps.folder'
            });
            const folder = await createRes.json();
            state.folderId = folder.id;
        }
        localStorage.setItem('tt_drive_folder', state.folderId);
    }

    const cache = {}, filas = {};
    let pendientes = 0;
    // Al volver a la app se descartan los datos en memoria (otro dispositivo pudo cambiarlos)
    document.addEventListener('visibilitychange', () => { Object.keys(cache).forEach(k => delete cache[k]); });

    const crudo = {};
    let carga = null;

    function interpretar(tabKey, rows) {
        crudo[tabKey] = rows;
        const items = rows.filter(r => r && r[1]).map(r => {
            try { return JSON.parse(r[1]); } catch (e) { return null; }
        }).filter(v => v !== null);
        if (tabKey === 'preferences' || tabKey === 'accountBalance') return items[0] || { ...DEFAULTS[tabKey] };
        return items;
    }

    async function sheetRead(tabKey) {
        const res = await gapi('GET', `${SHEETS_API}/${state.sheetId}/values/${encodeURIComponent(TABS[tabKey] + '!A:B')}`);
        return interpretar(tabKey, (await res.json()).values || []);
    }

    // Todas las pestañas en una sola llamada
    function cargarTodo() {
        if (!carga) carga = (async () => {
            const claves = Object.keys(TABS);
            const q = claves.map(k => 'ranges=' + encodeURIComponent(TABS[k] + '!A:B')).join('&');
            const res = await gapi('GET', `${SHEETS_API}/${state.sheetId}/values:batchGet?${q}`);
            const data = await res.json();
            claves.forEach((k, i) => { cache[k] = JSON.stringify(interpretar(k, data.valueRanges[i].values || [])); });
        })().finally(() => { carga = null; });
        return carga;
    }

    // Solo se escriben las filas que cambiaron; las nuevas se insertan al final
    async function sheetWrite(tabKey, items) {
        const tab = TABS[tabKey];
        if (!crudo[tabKey]) await sheetRead(tabKey);
        const nuevas = new Map((items || []).map(it => [String(KEY_FN[tabKey](it)), JSON.stringify(it)]));
        const data = [];
        crudo[tabKey].forEach((r, i) => {
            if (!r || !r[1]) return;
            const k = String(r[0]), v = nuevas.get(k);
            if (v !== r[1]) data.push({ range: `${tab}!A${i + 1}:B${i + 1}`, values: [v === undefined ? ['', ''] : [k, v]] });
            nuevas.delete(k);
        });
        delete crudo[tabKey];
        if (data.length) await gapi('POST', `${SHEETS_API}/${state.sheetId}/values:batchUpdate`, { valueInputOption: 'RAW', data });
        if (nuevas.size) await gapi('POST',
            `${SHEETS_API}/${state.sheetId}/values/${encodeURIComponent(tab + '!A:B')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
            { values: [...nuevas] });
    }

    async function readEntity(tabKey, usarCache) {
        await ensureSpreadsheet();
        if (usarCache) {
            if (!cache[tabKey]) await cargarTodo();
            return JSON.parse(cache[tabKey]);
        }
        const items = await sheetRead(tabKey);
        cache[tabKey] = JSON.stringify(items);
        return items;
    }

    async function writeEntity(tabKey, items) {
        await ensureSpreadsheet();
        delete cache[tabKey];
        await sheetWrite(tabKey, items);
        cache[tabKey] = JSON.stringify(tabKey === 'preferences' || tabKey === 'accountBalance' ? items[0] : items);
    }

    // ---------- Lógica de negocio (portada de server.js) ----------

    function calculateOperationStatus(operation) {
        if (!operation.opciones && !operation.options) return 'ABIERTA';
        const options = operation.opciones || operation.options;
        const allSold = options.every(opt => opt.status === 'Vendida');
        return allSold ? 'CERRADA' : 'ABIERTA';
    }

    function calculateAutoColor(operation) {
        if (!operation.opciones || operation.opciones.length === 0) return '#3498db';
        const options = operation.opciones;
        const soldOptions = options.filter(opt => opt.status === 'Vendida');
        if (soldOptions.length === 0) return '#3498db';
        let totalProfit = 0;
        soldOptions.forEach(opt => {
            if (opt.profitPercentage !== null && opt.profitPercentage !== undefined) {
                totalProfit += opt.profitPercentage;
            }
        });
        const avgProfit = totalProfit / soldOptions.length;
        if (avgProfit > 0) return '#2ecc71';
        if (avgProfit < 0) return '#e74c3c';
        return '#3498db';
    }

    function normalizeOperationFields(operation) {
        const fieldMapping = {
            'buyPrice': 'precioCompra',
            'buyDate': 'fechaCompra',
            'buyTime': 'horaCompra',
            'locked': 'bloqueada',
            'action': 'accion',
            'type': 'tipoOpcion',
            'options': 'opciones',
            'comments': 'comentario',
            'color': 'colorMarca',
            'strategy': 'estrategia'
        };
        const normalized = { ...operation };
        Object.entries(fieldMapping).forEach(([oldField, newField]) => {
            if (normalized.hasOwnProperty(oldField)) {
                normalized[newField] = normalized[oldField];
                delete normalized[oldField];
            }
        });
        if (!normalized.estado) {
            normalized.estado = calculateOperationStatus(normalized);
        }
        if (!normalized.colorMarca) {
            normalized.colorMarca = 'NONE';
        }
        if (normalized.estrategia && typeof normalized.estrategia === 'string') {
            normalized.estrategia = { nombre: normalized.estrategia, autor: '' };
        }
        return normalized;
    }

    function computeStatistics(operations) {
        let allOptions = [];
        operations.forEach(op => {
            if (op.opciones && op.opciones.length > 0) {
                op.opciones.forEach(opt => allOptions.push({ ...opt, operation: op }));
            }
        });
        const soldOptions = allOptions.filter(o => o.status === 'Vendida');
        const profitableOptions = soldOptions.filter(o => o.profitPercentage > 0);
        const lossOptions = soldOptions.filter(o => o.profitPercentage < 0);
        const byAction = {};
        soldOptions.forEach(opt => {
            const action = opt.operation.accion;
            if (!byAction[action]) byAction[action] = { total: 0, count: 0 };
            if (opt.profitPercentage !== null) {
                byAction[action].total += opt.profitPercentage;
                byAction[action].count++;
            }
        });
        const byStrategy = {};
        soldOptions.forEach(opt => {
            const strategy = opt.operation.estrategia?.nombre || 'Sin estrategia';
            if (!byStrategy[strategy]) byStrategy[strategy] = { total: 0, count: 0 };
            if (opt.profitPercentage !== null) {
                byStrategy[strategy].total += opt.profitPercentage;
                byStrategy[strategy].count++;
            }
        });
        const sortedByProfit = soldOptions
            .filter(o => o.profitPercentage !== null)
            .sort((a, b) => b.profitPercentage - a.profitPercentage);
        return {
            totalOptions: allOptions.length,
            soldOptions: soldOptions.length,
            profitableOptions: profitableOptions.length,
            lossOptions: lossOptions.length,
            byAction: Object.entries(byAction).map(([action, data]) => ({
                action,
                averageProfit: data.count > 0 ? data.total / data.count : 0,
                totalProfit: data.total,
                count: data.count
            })),
            byStrategy: Object.entries(byStrategy).map(([strategy, data]) => ({
                strategy,
                averageProfit: data.count > 0 ? data.total / data.count : 0,
                totalProfit: data.total,
                count: data.count
            })),
            bestPerformances: sortedByProfit.slice(0, 10),
            worstPerformances: sortedByProfit.slice(-10).reverse()
        };
    }

    // ---------- Drive: imágenes ----------

    async function uploadImageToDrive(file) {
        await ensureSpreadsheet(); // asegura folderId también
        const boundary = '-------tracker' + Math.random().toString(36).slice(2);
        const meta = {
            name: file.name || ('img-' + Date.now()),
            parents: [state.folderId]
        };
        const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`;
        const tail = `\r\n--${boundary}--`;
        const blob = new Blob([head, file, tail], { type: `multipart/related; boundary=${boundary}` });
        const res = await gapi('POST', `${DRIVE_UPLOAD}?uploadType=multipart&fields=id`, blob);
        const data = await res.json();
        // Hacer la imagen visible por enlace (necesario para <img> sin token)
        try {
            await gapi('POST', `${DRIVE_API}/files/${data.id}/permissions`, {
                role: 'reader',
                type: 'anyone'
            });
        } catch (e) {
            console.warn('No se pudo compartir la imagen públicamente:', e);
        }
        return data.id;
    }

    // ---------- Router apiFetch ----------

    function parsePath(url) {
        const clean = url.split('?')[0];
        const m = clean.match(/^\/api\/(.+)$/);
        if (!m) return null;
        return m[1].split('/').map(decodeURIComponent);
    }

    async function handleApi(url, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        let body = options.body;
        if (typeof body === 'string') {
            try { body = JSON.parse(body); } catch (e) { /* FormData u otro */ }
        }
        const seg = parsePath(url);
        if (!seg) return errorResponse('Ruta no encontrada', 404);

        // upload-image (FormData)
        if (seg[0] === 'upload-image' && method === 'POST') {
            const fd = options.body;
            const file = fd && fd.get ? fd.get('image') : null;
            if (!file) return errorResponse('No se subió ningún archivo', 400);
            const fileId = await uploadImageToDrive(file);
            return jsonResponse({ filename: fileId, path: imageUrl(fileId) });
        }

        const resource = seg[0];
        const id = seg[1];
        const sub = seg[2];
        const subId = seg[3];

        try {
            // ===== OPERACIONES =====
            if (resource === 'operations') {
                const ops = await readEntity('operations', method === 'GET');
                if (!id) {
                    if (method === 'GET') return jsonResponse(ops);
                    if (method === 'POST') {
                        let op = normalizeOperationFields(body || {});
                        op.id = genId();
                        op.createdAt = new Date().toISOString();
                        if (!op.colorMarca || op.colorMarca === 'NONE') {
                            op.colorMarca = calculateAutoColor(op);
                        }
                        ops.push(op);
                        await writeEntity('operations', ops);
                        return jsonResponse(op);
                    }
                } else {
                    const index = ops.findIndex(o => o.id === id);
                    if (index === -1) return errorResponse('Operación no encontrada', 404);
                    if (method === 'PUT' && !sub) {
                        const isUpdatingLock = body && (body.hasOwnProperty('bloqueada') || body.hasOwnProperty('locked'));
                        if (ops[index].bloqueada && !isUpdatingLock) {
                            return errorResponse('Operación bloqueada', 403);
                        }
                        let updated = normalizeOperationFields({ ...ops[index], ...(body || {}) });
                        if (!(body && (body.hasOwnProperty('colorMarca') || body.hasOwnProperty('color')))) {
                            updated.colorMarca = calculateAutoColor(updated);
                        }
                        const quitadas = (ops[index].images || []).filter(f => !(updated.images || []).includes(f));
                        ops[index] = updated;
                        await writeEntity('operations', ops);
                        for (const f of quitadas) {
                            await gapi('PATCH', `${DRIVE_API}/files/${f}`, { trashed: true }).catch(e => console.warn('No se pudo enviar a la papelera', e));
                        }
                        return jsonResponse(updated);
                    }
                    if (method === 'DELETE' && !sub) {
                        if (ops[index].bloqueada) return errorResponse('Operación bloqueada', 403);
                        const [borrada] = ops.splice(index, 1);
                        await writeEntity('operations', ops);
                        await Promise.all((borrada.images || []).map(f => gapi('PATCH', `${DRIVE_API}/files/${f}`, { trashed: true }).catch(e => console.warn(e))));
                        return jsonResponse({ success: true });
                    }
                    // sub-rutas de opciones
                    if (sub === 'options') {
                        const operation = ops[index];
                        if (method === 'POST' && !subId) {
                            if (operation.bloqueada) return errorResponse('Operación bloqueada', 403);
                            if (!operation.opciones) operation.opciones = [];
                            const newOption = { ...(body || {}) };
                            newOption.id = genId();
                            newOption.operationId = id;
                            if (newOption.sellPrice !== null && newOption.sellPrice !== undefined && newOption.sellPrice !== '') {
                                newOption.status = 'Vendida';
                                const buyPrice = operation.precioCompra;
                                if (buyPrice && buyPrice > 0) {
                                    newOption.profitPercentage = ((parseFloat(newOption.sellPrice) - buyPrice) / buyPrice) * 100;
                                } else {
                                    newOption.profitPercentage = null;
                                }
                            } else {
                                newOption.status = 'Comprada';
                                newOption.profitPercentage = null;
                            }
                            newOption.sellPrice = (newOption.sellPrice !== null && newOption.sellPrice !== undefined && newOption.sellPrice !== '') ? parseFloat(newOption.sellPrice) : null;
                            newOption.sellDate = newOption.sellDate || null;
                            newOption.sellTime = newOption.sellTime || null;
                            operation.opciones.push(newOption);
                            operation.estado = calculateOperationStatus(operation);
                            operation.colorMarca = calculateAutoColor(operation);
                            await writeEntity('operations', ops);
                            return jsonResponse(newOption);
                        }
                        if (subId) {
                            if (!operation.opciones) operation.opciones = [];
                            const optIndex = operation.opciones.findIndex(o => o.id === subId);
                            if (optIndex === -1) return errorResponse('Opción no encontrada', 404);
                            if (method === 'PUT') {
                                if (operation.bloqueada) return errorResponse('Operación bloqueada', 403);
                                const option = operation.opciones[optIndex];
                                Object.assign(option, body || {});
                                const b = body || {};
                                if (b.sellPrice !== null && b.sellPrice !== undefined && b.sellPrice !== '') {
                                    option.status = 'Vendida';
                                    option.sellPrice = parseFloat(b.sellPrice);
                                    const buyPrice = operation.precioCompra;
                                    if (buyPrice && buyPrice > 0) {
                                        option.profitPercentage = ((option.sellPrice - buyPrice) / buyPrice) * 100;
                                    } else {
                                        option.profitPercentage = null;
                                    }
                                } else if (b.sellPrice === null || b.sellPrice === '' || b.sellPrice === undefined) {
                                    option.status = 'Comprada';
                                    option.sellPrice = null;
                                    option.profitPercentage = null;
                                }
                                option.sellDate = b.sellDate || null;
                                option.sellTime = b.sellTime || null;
                                operation.estado = calculateOperationStatus(operation);
                                operation.colorMarca = calculateAutoColor(operation);
                                await writeEntity('operations', ops);
                                return jsonResponse(option);
                            }
                            if (method === 'DELETE') {
                                if (operation.bloqueada) return errorResponse('Operación bloqueada', 403);
                                operation.opciones.splice(optIndex, 1);
                                operation.estado = calculateOperationStatus(operation);
                                operation.colorMarca = calculateAutoColor(operation);
                                await writeEntity('operations', ops);
                                return jsonResponse({ success: true });
                            }
                        }
                    }
                }
            }

            // ===== ACCIONES =====
            if (resource === 'actions') {
                const actions = await readEntity('actions', method === 'GET');
                if (!id) {
                    if (method === 'GET') return jsonResponse(actions);
                    if (method === 'POST') {
                        const name = body && body.name;
                        if (name && !actions.includes(name)) {
                            actions.push(name);
                            await writeEntity('actions', actions);
                        }
                        return jsonResponse(actions);
                    }
                } else if (method === 'DELETE') {
                    const name = decodeURIComponent(id);
                    const filtered = actions.filter(a => a !== name);
                    await writeEntity('actions', filtered);
                    return jsonResponse(filtered);
                }
            }

            // ===== ESTRATEGIAS =====
            if (resource === 'strategies') {
                const strategies = await readEntity('strategies', method === 'GET');
                if (!id) {
                    if (method === 'GET') return jsonResponse(strategies);
                    if (method === 'POST') {
                        const newStrategy = {
                            id: Date.now().toString(),
                            name: body.name,
                            author: body.author || '',
                            description: body.description || ''
                        };
                        strategies.push(newStrategy);
                        await writeEntity('strategies', strategies);
                        return jsonResponse(newStrategy);
                    }
                } else {
                    const index = strategies.findIndex(s => s.id === id);
                    if (index === -1) return errorResponse('Estrategia no encontrada', 404);
                    if (method === 'PUT') {
                        strategies[index] = { ...strategies[index], ...(body || {}) };
                        await writeEntity('strategies', strategies);
                        return jsonResponse(strategies[index]);
                    }
                    if (method === 'DELETE') {
                        strategies.splice(index, 1);
                        await writeEntity('strategies', strategies);
                        return jsonResponse({ success: true });
                    }
                }
            }

            // ===== HISTORIAL DE CUENTA / RETIROS =====
            if (resource === 'account-history' || resource === 'withdrawals') {
                const tabKey = resource === 'account-history' ? 'accountHistory' : 'withdrawals';
                const items = await readEntity(tabKey, method === 'GET');
                const balance = method === 'GET' ? null : await readEntity('accountBalance');
                const isHistory = resource === 'account-history';
                const sign = isHistory ? 1 : -1;

                if (!id) {
                    if (method === 'GET') return jsonResponse(items);
                    if (method === 'POST') {
                        const entry = {
                            id: Date.now().toString(),
                            date: body.date || new Date().toISOString().split('T')[0],
                            amount: body.amount,
                            notes: body.notes || ''
                        };
                        items.push(entry);
                        balance.currentAmount = (balance.currentAmount || 0) + sign * body.amount;
                        await writeEntity('accountBalance', [balance]);
                        await writeEntity(tabKey, items);
                        return jsonResponse(entry);
                    }
                } else {
                    const index = items.findIndex(h => h.id === id);
                    if (index === -1) return errorResponse('Entrada no encontrada', 404);
                    if (method === 'PUT') {
                        const oldAmount = items[index].amount;
                        const newAmount = body.amount;
                        balance.currentAmount = (balance.currentAmount || 0) - sign * oldAmount + sign * newAmount;
                        items[index] = { ...items[index], ...(body || {}) };
                        await writeEntity('accountBalance', [balance]);
                        await writeEntity(tabKey, items);
                        return jsonResponse(items[index]);
                    }
                    if (method === 'DELETE') {
                        balance.currentAmount = (balance.currentAmount || 0) - sign * items[index].amount;
                        items.splice(index, 1);
                        await writeEntity('accountBalance', [balance]);
                        await writeEntity(tabKey, items);
                        return jsonResponse({ success: true });
                    }
                }
            }

            // ===== PREFERENCIAS =====
            if (resource === 'preferences') {
                const prefs = await readEntity('preferences', method === 'GET');
                if (method === 'GET') return jsonResponse(prefs);
                if (method === 'PUT') {
                    const updated = { ...prefs, ...(body || {}) };
                    await writeEntity('preferences', [updated]);
                    return jsonResponse(updated);
                }
            }

            // ===== SALDO =====
            if (resource === 'account-balance') {
                const balance = await readEntity('accountBalance', method === 'GET');
                if (method === 'GET') return jsonResponse(balance);
                if (method === 'PUT') {
                    if ((balance.locked || balance.bloqueada) && body && body.currentAmount !== undefined) {
                        return errorResponse('El saldo está bloqueado', 403);
                    }
                    const updated = { ...balance, ...(body || {}) };
                    await writeEntity('accountBalance', [updated]);
                    return jsonResponse(updated);
                }
            }

            // ===== ESTADÍSTICAS =====
            if (resource === 'statistics' && method === 'GET') {
                const ops = await readEntity('operations', true);
                return jsonResponse(computeStatistics(ops));
            }

            return errorResponse('Ruta no encontrada', 404);
        } catch (e) {
            console.error('apiFetch cloud error:', e);
            return errorResponse(e.message || 'Error interno', 500);
        }
    }

    // ---------- API pública ----------

    async function apiFetch(url, options = {}) {
        const escribe = options.method && options.method !== 'GET';
        let aviso = document.getElementById('avisoGuardando');
        if (escribe) {
            if (!aviso) {
                // <dialog> modal: queda por encima de otras ventanas e impide el doble clic
                aviso = document.createElement('dialog');
                aviso.id = 'avisoGuardando';
                aviso.textContent = '⏳ Guardando…';
                document.body.appendChild(aviso);
            }
            pendientes++;
            if (!aviso.open) aviso.showModal();
        }
        try {
            const res = await (state.mode === 'local' ? fetch(url, options) : handleApi(url, options));
            if (escribe && !res.ok) {
                const err = await res.clone().json().catch(() => ({}));
                alert('❌ No se guardó: ' + (err.error || res.status));
            }
            return res;
        } finally {
            if (escribe && --pendientes === 0) aviso.close();
        }
    }

    function imageUrl(id) {
        if (!id) return '';
        if (state.mode === 'cloud') {
            return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`;
        }
        return `/images/${id}`;
    }

    async function init() {
        state.mode = await detectMode();
        if (state.mode === 'local') return;
        await loadGIS();
        await ensureAuth();
        // Actualizar info de almacenamiento en Ajustes
        const info = document.getElementById('storageModeInfo');
        if (info) info.textContent = '☁️ Google Drive + Google Sheets (nube)';
        const cloudSection = document.getElementById('cloudDataSection');
        if (cloudSection) cloudSection.style.display = 'block';
        const migrateBtn = document.getElementById('btnMigrateLocal');
        if (migrateBtn) {
            migrateBtn.style.display = 'inline-block';
            migrateBtn.addEventListener('click', async () => {
                const status = document.getElementById('migrateStatus');
                try {
                    migrateBtn.disabled = true;
                    if (status) status.textContent = ' Importando...';
                    const result = await migrateFromLocal();
                    if (status) status.textContent = ` Listo: ${result.operations} operaciones, ${result.images} imágenes.`;
                } catch (e) {
                    console.error(e);
                    if (status) status.textContent = ' Error: ' + e.message;
                } finally {
                    migrateBtn.disabled = false;
                }
            });
        }
    }

    // ---------- Migración desde servidor local ----------

    async function migrateFromLocal(baseUrl = LOCAL_URL) {
        const get = async (p) => {
            const r = await fetch(baseUrl + p);
            if (!r.ok) throw new Error('No se pudo leer ' + p + ' desde ' + baseUrl);
            return r.json();
        };
        const [operations, actions, strategies, accountHistory, withdrawals, preferences, accountBalance] = await Promise.all([
            get('/api/operations'), get('/api/actions'), get('/api/strategies'),
            get('/api/account-history'), get('/api/withdrawals'),
            get('/api/preferences'), get('/api/account-balance')
        ]);

        // Subir imágenes de cada operación a Drive
        let imageCount = 0;
        for (const op of operations) {
            if (op.images && op.images.length) {
                const newImages = [];
                for (const fname of op.images) {
                    try {
                        const imgRes = await fetch(`${baseUrl}/images/${fname}`);
                        if (!imgRes.ok) { newImages.push(fname); continue; }
                        const blob = await imgRes.blob();
                        const file = new File([blob], fname, { type: blob.type || 'image/png' });
                        const fileId = await uploadImageToDrive(file);
                        newImages.push(fileId);
                        imageCount++;
                    } catch (e) {
                        console.warn('No se pudo migrar imagen', fname, e);
                        newImages.push(fname);
                    }
                }
                op.images = newImages;
            }
        }

        await writeEntity('operations', operations);
        await writeEntity('actions', actions);
        await writeEntity('strategies', strategies);
        await writeEntity('accountHistory', accountHistory);
        await writeEntity('withdrawals', withdrawals);
        await writeEntity('preferences', [preferences || DEFAULTS.preferences]);
        await writeEntity('accountBalance', [accountBalance || DEFAULTS.accountBalance]);

        return { operations: operations.length, images: imageCount };
    }

    window.apiFetch = apiFetch;
    window.imageUrl = imageUrl;
    async function renombrarFoto(id, base) {
        const actual = await (await gapi('GET', `${DRIVE_API}/files/${id}?fields=name`)).json();
        const name = base + ((actual.name || '').match(/\.\w+$/) || ['.png'])[0];
        if (name !== actual.name) await gapi('PATCH', `${DRIVE_API}/files/${id}`, { name });
    }

    window.TrackerAPI = {
        renombrarFoto,
        init,
        migrateFromLocal,
        get mode() { return state.mode; },
        // Hooks para pruebas locales (no usar en producción)
        _handleApi: handleApi,
        _setMode: (m) => { state.mode = m; },
        _setToken: () => { state.token = 'test-token'; state.tokenExpiry = Date.now() + 3600000; },
        _ensureBackend: ensureSpreadsheet
    };
})();
