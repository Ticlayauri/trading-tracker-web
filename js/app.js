// Estado global de la aplicación

let appState = {

    operations: [],

    actions: [],

    strategies: [],

    accountHistory: [],

    withdrawals: [],

    preferences: { theme: 'light' },

    isGrouped: true,

    currentOperation: null,

    currentOption: null,

    currentColorOperation: null,

    // Estado del calendario

    calendar: {

        currentDate: new Date(),

        currentMonth: new Date().getMonth(),

        currentYear: new Date().getFullYear(),

        selectedRange: null,

        isSelecting: false,

        startDate: null,

        endDate: null,

        dailyData: new Map() // fecha -> {total, trades, profit, loss}

    }

};



// Inicialización

document.addEventListener('DOMContentLoaded', async () => {

    console.log('Inicializando aplicación...');

    if (window.TrackerAPI) await TrackerAPI.init();

    await loadAllData();

    setupEventListeners();

    setupTabs();

    setupViewToggle();

    setupCalendar();

    updateUI();

    setTodayDates();

    console.log('Aplicación inicializada. Acciones:', appState.actions.length, 'Estrategias:', appState.strategies.length);

});



// ========== CARGA DE DATOS ==========

async function loadAllData() {

    try {

        appState.operations = await apiFetch('/api/operations').then(r => r.json());

        appState.actions = await apiFetch('/api/actions').then(r => r.json());

        appState.strategies = await apiFetch('/api/strategies').then(r => r.json());

        appState.accountHistory = await apiFetch('/api/account-history').then(r => r.json());

        appState.withdrawals = await apiFetch('/api/withdrawals').then(r => r.json());

        appState.preferences = await apiFetch('/api/preferences').then(r => r.json());

        

        // Aplicar tema

        if (appState.preferences.theme) {

            if (appState.preferences.theme === 'custom' && appState.preferences.customTheme) {

                // El tema personalizado se aplicará desde advanced.js después de que se cargue

                setTimeout(() => {

                    if (typeof applyCustomTheme === 'function') {

                        applyCustomTheme(appState.preferences.customTheme);

                    }

                }, 100);

            } else if (appState.preferences.theme === 'default') {

                document.documentElement.removeAttribute('data-theme');

            } else {

                document.documentElement.setAttribute('data-theme', appState.preferences.theme);

            }

            const themeSelectors = ['themeSelector', 'settingsTheme'];

            themeSelectors.forEach(id => {

                const el = document.getElementById(id);

                if (el) el.value = appState.preferences.theme;

            });

        }

    } catch (error) {

        console.error('Error cargando datos:', error);

    }

}



// ========== CONFIGURACIÓN DE EVENTOS ==========

function setupEventListeners() {

    // Botones principales

    document.getElementById('btnNewOperation')?.addEventListener('click', () => switchTab('new-operation'));

    

    // Formulario de nueva operación

    const newOperationForm = document.getElementById('newOperationForm');

    if (newOperationForm) {

        newOperationForm.addEventListener('submit', saveNewOperation);

        console.log('✅ Formulario de nueva operación registrado correctamente');

    } else {

        console.error('❌ ERROR: Formulario newOperationForm no encontrado en el DOM');

    }

    

    const btnGenerateOptions = document.getElementById('btnGenerateOptions');

    if (btnGenerateOptions) {

        btnGenerateOptions.addEventListener('click', generateOptionsFields);

        console.log('✅ Botón generar opciones registrado');

    } else {

        console.error('❌ ERROR: Botón btnGenerateOptions no encontrado');

    }

    

    // Formulario de edición de operación

    document.getElementById('operationForm')?.addEventListener('submit', saveOperation);

    document.getElementById('btnCancelOperation')?.addEventListener('click', closeOperationModal);

    document.getElementById('btnAddOption')?.addEventListener('click', addOptionToForm);

    document.getElementById('btnGenerateOptionsEdit')?.addEventListener('click', generateOptionsFieldsEdit);

    document.getElementById('operationImages')?.addEventListener('change', handleImageUpload);

    document.getElementById('newOperationImages')?.addEventListener('change', handleNewOperationImageUpload);

    setupImageViewer();

    

    // Formulario de opción

    document.getElementById('optionForm')?.addEventListener('submit', saveOption);

    document.getElementById('btnCancelOption')?.addEventListener('click', closeOptionModal);

    document.getElementById('optionSellPrice')?.addEventListener('input', updateOptionProfitDisplay);

    

    // Cerrar modales

    document.querySelectorAll('.close').forEach(btn => {

        btn.addEventListener('click', (e) => {

            const modal = e.target.closest('.modal');

            if (modal) modal.style.display = 'none';

        });

    });

    

    // Filtros y ordenamiento

    document.getElementById('filterStatus')?.addEventListener('change', updateOperationsDisplay);

    document.getElementById('filterAction')?.addEventListener('change', updateOperationsDisplay);

    document.getElementById('filterStrategy')?.addEventListener('change', updateOperationsDisplay);

    document.getElementById('filterType')?.addEventListener('change', updateOperationsDisplay);

    document.getElementById('sortBy')?.addEventListener('change', updateOperationsDisplay);

    document.getElementById('searchInput')?.addEventListener('input', updateOperationsDisplay);

    

    // Gestión de acciones

    document.getElementById('btnAddAction')?.addEventListener('click', addAction);

    

    // Gestión de estrategias

    document.getElementById('btnAddStrategy')?.addEventListener('click', addStrategy);

    

    // Gestión de cuenta

    document.getElementById('btnAddAccountEntry')?.addEventListener('click', addAccountEntry);

    document.getElementById('btnAddWithdrawal')?.addEventListener('click', addWithdrawal);

    

    // Exportar

    document.getElementById('btnExportData')?.addEventListener('click', exportData);

    

    // Configuración - Tema

    document.getElementById('themeSelector')?.addEventListener('change', changeTheme);

    // El settingsTheme se maneja en advanced.js para evitar conflictos

}



function setupTabs() {

    document.querySelectorAll('.tab').forEach(tab => {

        tab.addEventListener('click', () => {

            const tabName = tab.dataset.tab;

            switchTab(tabName);

        });

    });

}



function setupViewToggle() {

    document.getElementById('btnGrouped')?.addEventListener('click', () => {

        appState.isGrouped = true;

        document.getElementById('btnGrouped').classList.add('active');

        document.getElementById('btnUngrouped').classList.remove('active');

        updateOperationsDisplay();

    });

    

    document.getElementById('btnUngrouped')?.addEventListener('click', () => {

        appState.isGrouped = false;

        document.getElementById('btnUngrouped').classList.add('active');

        document.getElementById('btnGrouped').classList.remove('active');

        updateOperationsDisplay();

    });

}



function switchTab(tabName) {

    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));

    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));

    

    const tab = document.querySelector(`[data-tab="${tabName}"]`);

    if (tab) tab.classList.add('active');

    

    // Mapeo de nombres de pestañas a IDs de paneles

    const panelIdMap = {

        'operations': 'panelOperations',

        'new-operation': 'panelNew-operation',

        'performance-calendar': 'panelPerformance-calendar',

        'actions': 'panelActions',

        'strategies': 'panelStrategies',

        'statistics': 'panelStatistics',

        'account': 'panelAccount',

        'export': 'panelExport',

        'settings': 'panelSettings'

    };

    

    const panelId = panelIdMap[tabName] || `panel${tabName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('')}`;

    const panel = document.getElementById(panelId);

    if (panel) {

        panel.classList.add('active');

        console.log(`Panel activado: ${panelId}`);

    } else {

        console.error(`Panel no encontrado: ${panelId} para tab: ${tabName}`);

    }

    

    if (tabName === 'statistics') {

        updateStatistics();

    } else if (tabName === 'performance-calendar') {

        updateCalendarDisplay();

    } else if (tabName === 'actions') {

        updateActionsList();

    } else if (tabName === 'strategies') {

        updateStrategiesList();

    } else if (tabName === 'account') {

        updateAccountDisplay();

        if (typeof loadAccountBalance === 'function') loadAccountBalance();

        if (typeof updateCapitalEvolutionChart === 'function') updateCapitalEvolutionChart();

        if (typeof updateAccountSummary === 'function') updateAccountSummary();

    } else if (tabName === 'settings') {

        updateSettingsDisplay();

    } else if (tabName === 'new-operation') {

        resetNewOperationForm();

        // Asegurar que los selectores estén actualizados

        updateSelectOptions();

        console.log('Formulario de nueva operación listo. Acciones disponibles:', appState.actions.length);

    }

}



// ========== OPERACIONES ==========

function updateOperationsDisplay() {

    const container = document.getElementById('operationsList');

    if (!container) return;

    

    const filterStatus = document.getElementById('filterStatus')?.value || 'all';

    const filterAction = document.getElementById('filterAction')?.value || '';

    const filterStrategy = document.getElementById('filterStrategy')?.value || '';

    const filterType = document.getElementById('filterType')?.value || '';

    const sortBy = document.getElementById('sortBy')?.value || 'buyDate-desc';

    const searchText = document.getElementById('searchInput')?.value.toLowerCase() || '';

    

    console.log('updateOperationsDisplay - sortBy:', sortBy); // Debug

    

    let filtered = appState.operations.filter(op => {

        // Filtro de estado

        if (filterStatus === 'bought') {

            const hasSold = op.opciones?.some(opt => opt.status === 'Vendida');

            if (hasSold) return false;

        } else if (filterStatus === 'sold') {

            const hasSold = op.opciones?.some(opt => opt.status === 'Vendida');

            if (!hasSold) return false;

        }

        

        if (filterAction && op.accion !== filterAction) return false;

        if (filterStrategy && op.estrategia?.nombre !== filterStrategy) return false;

        if (filterType && op.tipoOpcion !== filterType) return false;

        if (searchText && !JSON.stringify(op).toLowerCase().includes(searchText)) return false;

        return true;

    });

    

    // Ordenar

    filtered = sortOperations(filtered, sortBy);

    

    if (appState.isGrouped) {

        displayGroupedOperations(filtered, container);

    } else {

        displayUngroupedOperations(filtered, container);

    }

}



function sortOperations(operations, sortBy) {

    const [field, direction] = sortBy.split('-');

    const sorted = [...operations];

    

    sorted.sort((a, b) => {

        let aVal, bVal;

        

        switch(field) {

            case 'buyDate':

                aVal = new Date(a.fechaCompra);

                bVal = new Date(b.fechaCompra);

                return direction === 'asc' ? aVal - bVal : bVal - aVal;

                

            case 'sellDate':

                aVal = getLatestSellDate(a);

                bVal = getLatestSellDate(b);

                if (aVal === null && bVal === null) return 0;

                if (aVal === null) return 1;

                if (bVal === null) return -1;

                return direction === 'asc' ? aVal - bVal : bVal - aVal;

                

            case 'action':

                aVal = a.accion.toLowerCase();

                bVal = b.accion.toLowerCase();

                return direction === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);

                

            case 'profit':

                aVal = getMaxProfitPercentage(a);

                bVal = getMaxProfitPercentage(b);

                if (aVal === null && bVal === null) return 0;

                if (aVal === null) return 1;

                if (bVal === null) return -1;

                return direction === 'asc' ? aVal - bVal : bVal - aVal;

                

            case 'loss':

                aVal = getMinProfitPercentage(a);

                bVal = getMinProfitPercentage(b);

                if (aVal === null && bVal === null) return 0;

                if (aVal === null || aVal >= 0) return 1;

                if (bVal === null || bVal >= 0) return -1;

                return direction === 'asc' ? aVal - bVal : bVal - aVal;

                

            default:

                return 0;

        }

    });

    

    return sorted;

}



function getLatestSellDate(operation) {

    if (!operation.opciones || operation.opciones.length === 0) return null;

    const dates = operation.opciones

        .filter(o => o.sellDate)

        .map(o => new Date(o.sellDate));

    return dates.length > 0 ? Math.max(...dates) : null;

}



function displayGroupedOperations(operations, container) {

    container.innerHTML = '';

    

    if (operations.length === 0) {

        container.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 40px;">No hay operaciones para mostrar</p>';

        return;

    }

    

    operations.forEach(operation => {

        const row = createOperationRow(operation, true);

        container.appendChild(row);

    });

}



function displayUngroupedOperations(operations, container) {

    container.innerHTML = '';

    

    let allOptions = [];

    operations.forEach(op => {

        if (op.opciones && op.opciones.length > 0) {

            op.opciones.forEach(opt => {

                allOptions.push({

                    ...opt,

                    operation: op

                });

            });

        } else {

            allOptions.push({

                id: op.id,

                operationId: op.id,

                sellPrice: null,

                sellDate: null,

                sellTime: null,

                profitPercentage: null,

                status: 'Comprada',

                operation: op

            });

        }

    });

    

    // Ordenar opciones individuales

    allOptions.sort((a, b) => {

        const aProfit = a.profitPercentage ?? -Infinity;

        const bProfit = b.profitPercentage ?? -Infinity;

        return bProfit - aProfit;

    });

    

    if (allOptions.length === 0) {

        container.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 40px;">No hay opciones para mostrar</p>';

        return;

    }

    

    allOptions.forEach(option => {

        const row = createOperationRow(option.operation, false, option);

        container.appendChild(row);

    });

}



function createOperationRow(operation, isGrouped = true, option = null) {

    const row = document.createElement('div');

    row.className = `operation-row ${operation.bloqueada ? 'locked' : ''}`;

    if (operation.colorMarca && operation.colorMarca !== 'NONE') {

        row.style.borderLeftColor = operation.colorMarca;

    }

    

    const maxProfit = getMaxProfitPercentage(operation);

    const totalOptions = operation.opciones ? operation.opciones.length : 0;

    const soldOptions = operation.opciones ? operation.opciones.filter(o => o.status === 'Vendida').length : 0;

    

    let profitDisplay = '';

    if (isGrouped) {

        if (maxProfit !== null) {

            profitDisplay = `<span class="${maxProfit >= 0 ? 'positive' : 'negative'}">${maxProfit >= 0 ? '📈' : '📉'} ${maxProfit.toFixed(2)}%</span>`;

        } else {

            profitDisplay = '<span class="none-indicator">Sin ventas</span>';

        }

    } else if (option) {

        if (option.profitPercentage !== null) {

            profitDisplay = `<span class="${option.profitPercentage >= 0 ? 'positive' : 'negative'}">${option.profitPercentage >= 0 ? '📈' : '📉'} ${option.profitPercentage.toFixed(2)}%</span>`;

        } else {

            profitDisplay = '<span class="none-indicator">Pendiente</span>';

        }

    }

    

    const sellDateDisplay = option?.sellDate ? formatDate(option.sellDate) : '<span class="none-indicator">NONE</span>';

    const sellPriceDisplay = option?.sellPrice ? `$${option.sellPrice}` : '<span class="none-indicator">NONE</span>';

    

    row.innerHTML = `

        <div class="operation-row-info">

            <div class="operation-row-title">${operation.accion} - ${operation.tipoOpcion}</div>

            <div class="operation-row-meta">

                <span>📅 Compra: ${formatDate(operation.fechaCompra)}</span>

                <span>💰 Precio: $${operation.precioCompra}</span>

                ${isGrouped ? `

                    <span>📦 Opciones: ${soldOptions}/${totalOptions}</span>

                ` : `

                    <span>� ${option.profitPercentage >= 0 ? '📈' : '📉'} ${option.profitPercentage?.toFixed(2) || '0'}%</span>

                `}

                <span>📊 ${operation.estrategia?.nombre || 'Sin estrategia'}</span>

                <span>${profitDisplay}</span>

                ${operation.bloqueada ? '<span>🔒 Bloqueada</span>' : ''}

            </div>

            ${isGrouped && operation.opciones && operation.opciones.length > 0 ? `

                <div class="operation-row-options">

                    ${operation.opciones.slice(0, 3).map(opt => `

                        <div class="mini-option ${opt.status === 'Vendida' ? (opt.profitPercentage >= 0 ? 'positive' : 'negative') : ''}">

                            ${opt.status === 'Vendida' ? `${opt.profitPercentage >= 0 ? '📈' : '📉'} ${opt.profitPercentage?.toFixed(1)}%` : '⏳'}

                        </div>

                    `).join('')}

                    ${operation.opciones.length > 3 ? `<div class="mini-option">+${operation.opciones.length - 3}</div>` : ''}

                </div>

            ` : ''}

        </div>

        <div class="row-actions">

            ${createRowActions(operation, option)}

        </div>

    `;

    

    return row;

}



function createRowActions(operation, option = null) {

    const locked = operation.bloqueada;

    const lockClass = locked ? 'active' : '';

    const lockIcon = locked ? '🔒' : '🔓';

    

    return `

        ${!locked ? `<button class="btn-edit" onclick="editOperation('${operation.id}')" title="Editar">✏️</button>` : ''}

        ${!locked ? `<button class="btn-delete" onclick="deleteOperation('${operation.id}')" title="Eliminar">🗑️</button>` : ''}

        <button class="btn-lock ${lockClass}" onclick="toggleLock('${operation.id}')" title="${locked ? 'Desbloquear' : 'Bloquear'}">${lockIcon}</button>

        <button class="btn-color" onclick="openColorModal('${operation.id}')" style="background-color: ${operation.colorMarca || '#3498db'};" title="Cambiar color">🎨</button>

        ${(operation.comentario || (operation.images && operation.images.length > 0)) ? `<button class="btn-details" onclick="showDetails('${operation.id}')" title="Ver detalles">👁️</button>` : ''}

        ${!locked && option ? `<button class="btn-edit" onclick="editOption('${operation.id}', '${option.id}')" title="Editar opción">✏️</button>` : ''}

    `;

}



// ========== FUNCIONES POR FILA ==========

async function toggleLock(operationId) {

    const operation = appState.operations.find(op => op.id === operationId);

    if (!operation) return;

    

    try {

        await apiFetch(`/api/operations/${operationId}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ bloqueada: !operation.bloqueada })

        });

        await loadAllData();

        updateOperationsDisplay();

    } catch (error) {

        console.error('Error cambiando bloqueo:', error);

    }

}



function openColorModal(operationId) {

    appState.currentColorOperation = operationId;

    const operation = appState.operations.find(op => op.id === operationId);

    document.getElementById('colorPicker').value = operation?.colorMarca || '#3498db';

    document.getElementById('colorModal').style.display = 'block';

}



document.getElementById('btnSaveColor')?.addEventListener('click', async () => {

    const color = document.getElementById('colorPicker').value;

    const operationId = appState.currentColorOperation;

    

    try {

        await apiFetch(`/api/operations/${operationId}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ colorMarca: color })

        });

        await loadAllData();

        updateOperationsDisplay();

        document.getElementById('colorModal').style.display = 'none';

    } catch (error) {

        console.error('Error cambiando color:', error);

    }

});



document.getElementById('btnCancelColor')?.addEventListener('click', () => {

    document.getElementById('colorModal').style.display = 'none';

});



let imageViewerSources = [];
let imageViewerIndex = 0;

function setupImageViewer() {
    const lightbox = document.getElementById('imageLightbox');
    if (!lightbox || lightbox.dataset.ready === '1') return;
    lightbox.dataset.ready = '1';

    document.addEventListener('click', (e) => {
        const img = e.target.closest('.image-preview img, .details-image-item img');
        if (!img || !img.getAttribute('src')) return;
        const container = img.closest('.images-preview, .details-images-grid');
        const sources = container
            ? Array.from(container.querySelectorAll('img')).map(el => el.src).filter(Boolean)
            : [img.src];
        openImageViewer(img.src, sources);
    });

    document.getElementById('imageLightboxClose')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeImageViewer();
    });
    document.getElementById('imageLightboxPrev')?.addEventListener('click', (e) => {
        e.stopPropagation();
        stepImageViewer(-1);
    });
    document.getElementById('imageLightboxNext')?.addEventListener('click', (e) => {
        e.stopPropagation();
        stepImageViewer(1);
    });
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) closeImageViewer();
    });
    document.addEventListener('keydown', (e) => {
        if (!lightbox.classList.contains('open')) return;
        if (e.key === 'Escape') closeImageViewer();
        if (e.key === 'ArrowLeft') stepImageViewer(-1);
        if (e.key === 'ArrowRight') stepImageViewer(1);
    });
}

function openImageViewer(src, sources) {
    imageViewerSources = sources && sources.length ? sources : [src];
    const index = imageViewerSources.indexOf(src);
    imageViewerIndex = index >= 0 ? index : 0;
    renderImageViewer();
    document.getElementById('imageLightbox')?.classList.add('open');
}

function stepImageViewer(delta) {
    if (imageViewerSources.length < 2) return;
    imageViewerIndex = (imageViewerIndex + delta + imageViewerSources.length) % imageViewerSources.length;
    renderImageViewer();
}

function renderImageViewer() {
    const img = document.getElementById('imageLightboxImg');
    const hint = document.getElementById('imageLightboxHint');
    const prev = document.getElementById('imageLightboxPrev');
    const next = document.getElementById('imageLightboxNext');
    if (!img) return;
    img.src = imageViewerSources[imageViewerIndex] || '';
    const multiple = imageViewerSources.length > 1;
    if (prev) prev.style.display = multiple ? 'flex' : 'none';
    if (next) next.style.display = multiple ? 'flex' : 'none';
    if (hint) {
        hint.textContent = multiple
            ? `${imageViewerIndex + 1} / ${imageViewerSources.length} · Esc para cerrar`
            : 'Esc o clic fuera de la imagen para cerrar';
    }
}

function closeImageViewer() {
    const lightbox = document.getElementById('imageLightbox');
    if (!lightbox) return;
    lightbox.classList.remove('open');
    const img = document.getElementById('imageLightboxImg');
    if (img) img.removeAttribute('src');
}

function showDetails(operationId) {

    const operation = appState.operations.find(op => op.id === operationId);

    if (!operation) return;

    

    const modal = document.getElementById('detailsModal');

    const title = document.getElementById('detailsTitle');

    const content = document.getElementById('detailsContent');

    

    title.textContent = `Detalles: ${operation.accion} - ${operation.tipoOpcion}`;

    

    let html = '';

    

    if (operation.comentario) {

        html += `<div style="margin-bottom: 20px;"><h3>Comentarios</h3><p>${operation.comentario}</p></div>`;

    }

    

    if (operation.images && operation.images.length > 0) {

        html += `<div><h3>Imágenes (${operation.images.length})</h3><div class="details-images-grid">`;

        operation.images.forEach(img => {

            html += `<div class="details-image-item"><img src="${imageUrl(img)}" alt="Imagen"></div>`;

        });

        html += `</div></div>`;

    }

    

    if (!html) {

        html = '<p style="color: var(--text-secondary);">No hay comentarios ni imágenes para mostrar.</p>';

    }

    

    content.innerHTML = html;

    modal.style.display = 'block';

}



// ========== NUEVA OPERACIÓN ==========

function resetNewOperationForm() {

    const form = document.getElementById('newOperationForm');

    if (form) {

        form.reset();

    }

    

    // Establecer valores por defecto

    const buyDate = document.getElementById('newOperationBuyDate');

    if (buyDate) {

        buyDate.value = formatDateKey(new Date());

    }

    

    const color = document.getElementById('newOperationColor');

    if (color) {

        color.value = '#3498db';

    }

    

    const quantity = document.getElementById('newOperationQuantity');

    if (quantity) {

        quantity.value = 1;

    }

    

    const buyTime = document.getElementById('newOperationBuyTime');

    if (buyTime) {

        buyTime.value = '';

    }

    

    const optionsList = document.getElementById('newOperationOptionsList');

    if (optionsList) {

        optionsList.innerHTML = '';

    }

    

    const imagesPreview = document.getElementById('newOperationImagesPreview');

    if (imagesPreview) {

        imagesPreview.innerHTML = '';

    }

    

    const imagesInput = document.getElementById('newOperationImages');

    if (imagesInput) {

        imagesInput.value = '';

    }

    

    // Actualizar selectores

    updateSelectOptions();

}



function generateOptionsFields() {

    const quantityInput = document.getElementById('newOperationQuantity');

    if (!quantityInput) return;

    

    const quantity = parseInt(quantityInput.value) || 1;

    if (quantity < 1) {

        alert('La cantidad debe ser al menos 1');

        return;

    }

    

    const container = document.getElementById('newOperationOptionsList');

    if (!container) return;

    

    container.innerHTML = '';

    

    for (let i = 0; i < quantity; i++) {

        const div = document.createElement('div');

        div.className = 'option-form-row';

        div.innerHTML = `

            <div class="option-form-row-header">

                <span class="option-form-row-number">Opción ${i + 1}</span>

            </div>

            <div class="form-row">

                <div class="form-group">

                    <label>Precio de Venta</label>

                    <input type="number" class="option-sell-price" step="0.01" placeholder="Dejar vacío si no vendida">

                </div>

                <div class="form-group">

                    <label>Fecha de Venta</label>

                    <input type="date" class="option-sell-date">

                </div>

                <div class="form-group">

                    <label>Hora de Venta</label>

                    <input type="time" class="option-sell-time">

                </div>

            </div>

        `;

        container.appendChild(div);

    }

}



async function saveNewOperation(e) {

    e.preventDefault();

    

    console.log('Iniciando guardado de nueva operación...');

    

    // Validar que haya acciones disponibles

    if (appState.actions.length === 0) {

        alert('⚠️ Primero debes agregar al menos una acción en la pestaña "Acciones"');

        return;

    }

    

    // Obtener valores del formulario

    const action = document.getElementById('newOperationAction').value;

    const type = document.getElementById('newOperationType').value;

    const buyPrice = document.getElementById('newOperationBuyPrice').value;

    const buyDate = document.getElementById('newOperationBuyDate').value;

    const buyTime = document.getElementById('newOperationBuyTime').value;

    const strategy = document.getElementById('newOperationStrategy').value;

    const comments = document.getElementById('newOperationComments').value;

    const color = document.getElementById('newOperationColor').value;

    const locked = document.getElementById('newOperationLocked').checked;

    const quantity = parseInt(document.getElementById('newOperationQuantity').value) || 1;

    

    // Validar campos requeridos

    if (!action || !type || !buyPrice || !buyDate) {

        alert('⚠️ Por favor completa todos los campos requeridos (marcados con *)');

        return;

    }

    

    if (quantity < 1) {

        alert('⚠️ La cantidad de opciones debe ser al menos 1');

        return;

    }

    

    try {

        // Preparar datos de la operación

        const formData = {

            accion: action,

            tipoOpcion: type,

            precioCompra: parseFloat(buyPrice),

            fechaCompra: buyDate,

            horaCompra: buyTime && buyTime.trim() !== '' ? buyTime : null,

            estrategia: strategy && strategy.trim() !== '' ? { nombre: strategy, autor: '' } : null,

            comentario: comments && comments.trim() !== '' ? comments : null,

            colorMarca: null, // Dejar que el servidor calcule el color automático

            bloqueada: false, // se bloquea al final, para no rechazar opciones

            codigo: nuevoCodigo(buyDate, action, type),

            ...camposExtra('new')

        };

        

        console.log('Creando operación con datos:', formData);

        

        // Crear operación

        const response = await apiFetch('/api/operations', {

            method: 'POST',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify(formData)

        });

        

        if (!response.ok) {

            const errorData = await response.json().catch(() => ({ error: 'Error desconocido' }));

            throw new Error(errorData.error || 'Error al crear la operación');

        }

        

        const operation = await response.json();

        console.log('Operación creada:', operation.id);

        

        // Obtener datos de opciones del formulario si fueron generados

        const optionsRows = document.querySelectorAll('#newOperationOptionsList .option-form-row');

        const optionsToCreate = [];

        

        if (optionsRows.length > 0) {

            // Usar los datos de los campos generados

            optionsRows.forEach((row, index) => {

                const sellPriceInput = row.querySelector('.option-sell-price');

                const sellDateInput = row.querySelector('.option-sell-date');

                const sellTimeInput = row.querySelector('.option-sell-time');

                

                const sellPriceValue = sellPriceInput ? sellPriceInput.value.trim() : '';

                let sellDate = sellDateInput ? sellDateInput.value : '';

                const sellTime = sellTimeInput ? sellTimeInput.value : '';

                

                // Si se está vendiendo (tiene precio de venta incluyendo 0) pero no se especificó fecha, usar fecha actual

                if (sellPriceValue !== '' && sellPriceValue !== null && sellPriceValue !== undefined && (!sellDate || sellDate === '')) {

                    const today = new Date();

                    sellDate = formatDateKey(today);

                }

                

                optionsToCreate.push({

                    sellPrice: (sellPriceValue !== '' && sellPriceValue !== null && sellPriceValue !== undefined) ? parseFloat(sellPriceValue) : null,

                    sellDate: sellDate && sellDate !== '' ? sellDate : null,

                    sellTime: sellTime && sellTime !== '' ? sellTime : null

                });

            });

        } else {

            // Crear opciones vacías según la cantidad

            for (let i = 0; i < quantity; i++) {

                optionsToCreate.push({

                    sellPrice: null,

                    sellDate: null,

                    sellTime: null

                });

            }

        }

        

        // Crear todas las opciones

        console.log(`Creando ${optionsToCreate.length} opciones...`);

        for (let i = 0; i < optionsToCreate.length; i++) {

            const optData = optionsToCreate[i];

            const optResponse = await apiFetch(`/api/operations/${operation.id}/options`, {

                method: 'POST',

                headers: { 'Content-Type': 'application/json' },

                body: JSON.stringify(optData)

            });

            

            if (!optResponse.ok) {

                console.error(`Error creando opción ${i + 1}`);

            } else {

                const createdOption = await optResponse.json();

                console.log(`Opción ${i + 1} creada:`, createdOption.id);

            }

        }

        

        // Subir imágenes si hay

        const imageFiles = document.getElementById('newOperationImages').files;

        if (imageFiles && imageFiles.length > 0) {

            console.log(`Subiendo ${imageFiles.length} imágenes...`);

            const images = [];

            for (let i = 0; i < imageFiles.length; i++) {

                const file = imageFiles[i];

                const formDataImg = new FormData();

                formDataImg.append('image', nombrarFoto(file, operation, i + 1));

                

                try {

                    const imgResponse = await apiFetch('/api/upload-image', {

                        method: 'POST',

                        body: formDataImg

                    });

                    

                    if (imgResponse.ok) {

                        const imgResult = await imgResponse.json();

                        images.push(imgResult.filename);

                        console.log(`Imagen ${i + 1} subida:`, imgResult.filename);

                    }

                } catch (imgError) {

                    console.error(`Error subiendo imagen ${i + 1}:`, imgError);

                }

            }

            

            if (images.length > 0) {

                await apiFetch(`/api/operations/${operation.id}`, {

                    method: 'PUT',

                    headers: { 'Content-Type': 'application/json' },

                    body: JSON.stringify({ images: images })

                });

            }

        }

        

        if (locked) await apiFetch(`/api/operations/${operation.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bloqueada: true }) });

        // Recargar datos y actualizar UI

        await loadAllData();

        updateOperationsDisplay();

        switchTab('operations');

        resetNewOperationForm();

        

        alert(`✅ Operación guardada exitosamente!\n\nAcción: ${action}\nTipo: ${type}\nOpciones: ${optionsToCreate.length}`);

    } catch (error) {

        console.error('Error guardando operación:', error);

        alert('❌ Error al guardar la operación:\n' + (error.message || 'Error desconocido') + '\n\nRevisa la consola para más detalles.');

    }

}



function generateOptionsFieldsEdit() {

    const quantity = parseInt(document.getElementById('operationQuantity').value) || 1;

    const container = document.getElementById('optionsList');

    container.innerHTML = '';

    

    for (let i = 0; i < quantity; i++) {

        addOptionToFormList();

    }

}



// ========== MODAL DE OPERACIÓN (EDICIÓN) ==========

function openOperationModal(operationId = null) {

    const modal = document.getElementById('operationModal');

    const form = document.getElementById('operationForm');

    const title = document.getElementById('modalTitle');

    

    if (operationId) {

        appState.currentOperation = appState.operations.find(op => op.id === operationId);

        title.textContent = 'Editar Operación';

        populateOperationForm(appState.currentOperation);

    } else {

        appState.currentOperation = null;

        title.textContent = 'Nueva Operación';

        form.reset();

        document.getElementById('operationImagesPreview').innerHTML = '';

        document.getElementById('optionsList').innerHTML = '';

        document.getElementById('operationColor').value = '#3498db';

        document.getElementById('operationBuyDate').value = formatDateKey(new Date());

    }

    

    updateSelectOptions();

    modal.style.display = 'block';

}



function closeOperationModal() {

    document.getElementById('operationModal').style.display = 'none';

    appState.currentOperation = null;

}



function populateOperationForm(operation) {

    document.getElementById('operationId').value = operation.id;

    document.getElementById('operationAction').value = operation.accion;

    document.getElementById('operationType').value = operation.tipoOpcion;

    document.getElementById('operationBuyPrice').value = operation.precioCompra;

    document.getElementById('operationBuyDate').value = operation.fechaCompra;

    document.getElementById('operationBuyTime').value = operation.horaCompra || '';

    document.getElementById('operationStrategy').value = operation.estrategia?.nombre || '';

    document.getElementById('operationComments').value = operation.comentario || '';

    document.getElementById('operationColor').value = operation.colorMarca || '#3498db';

    document.getElementById('operationLocked').checked = operation.bloqueada || false;

    document.getElementById('operationQuantity').value = operation.opciones?.length || 1;

    

    // Imágenes

    const preview = document.getElementById('operationImagesPreview');

    preview.innerHTML = '';

    if (operation.images && operation.images.length > 0) {

        operation.images.forEach(img => {

            const div = document.createElement('div');

            div.className = 'image-preview';

            div.innerHTML = `

                <img src="${imageUrl(img)}" alt="Preview">

                <button type="button" class="remove-image" onclick="removeImage('${img}', '${operation.id}')">×</button>

            `;

            preview.appendChild(div);

        });

    }

    

    // Opciones

    const optionsList = document.getElementById('optionsList');

    optionsList.innerHTML = '';

    if (operation.opciones && operation.opciones.length > 0) {

        operation.opciones.forEach(opt => {

            addOptionToFormList(opt);

        });

    }

}



async function saveOperation(e) {

    e.preventDefault();

    

    if (appState.currentOperation?.bloqueada) {

        alert('Esta operación está bloqueada y no se puede editar');

        return;

    }

    

    const formData = {

        accion: document.getElementById('operationAction').value,

        tipoOpcion: document.getElementById('operationType').value,

        precioCompra: parseFloat(document.getElementById('operationBuyPrice').value),

        fechaCompra: document.getElementById('operationBuyDate').value,

        horaCompra: document.getElementById('operationBuyTime').value || null,

        estrategia: document.getElementById('operationStrategy').value ? { nombre: document.getElementById('operationStrategy').value, autor: '' } : null,

        comentario: document.getElementById('operationComments').value || null,

        colorMarca: document.getElementById('operationColor').value,

        bloqueada: false,

        ...camposExtra('edit')

    };

    

    try {

        const response = await apiFetch(`/api/operations/${appState.currentOperation.id}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify(formData)

        });

        const operation = await response.json();

        

        // Guardar opciones

        const optionsData = Array.from(document.querySelectorAll('.option-form-item')).map(item => {

            const sellPriceValue = item.querySelector('.option-sell-price').value;

            const sellPrice = (sellPriceValue !== '' && sellPriceValue !== null && sellPriceValue !== undefined) ? parseFloat(sellPriceValue) : null;

            let sellDate = item.querySelector('.option-sell-date').value || null;

            const sellTime = item.querySelector('.option-sell-time').value || null;

            

            // Si se está vendiendo (tiene precio de venta incluyendo 0) pero no se especificó fecha, usar fecha actual

            if (sellPrice !== null && sellPrice !== undefined && (!sellDate || sellDate === '')) {

                const today = new Date();

                sellDate = formatDateKey(today);

            }

            

            return {

                id: item.dataset.optionId || null,

                sellPrice: sellPrice,

                sellDate: sellDate,

                sellTime: sellTime

            };

        });

        

        for (const optData of optionsData) {

            if (optData.id) {

                await apiFetch(`/api/operations/${operation.id}/options/${optData.id}`, {

                    method: 'PUT',

                    headers: { 'Content-Type': 'application/json' },

                    body: JSON.stringify(optData)

                });

            } else {

                await apiFetch(`/api/operations/${operation.id}/options`, {

                    method: 'POST',

                    headers: { 'Content-Type': 'application/json' },

                    body: JSON.stringify(optData)

                });

            }

        }

        

        if (document.getElementById('operationLocked').checked) await apiFetch(`/api/operations/${operation.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bloqueada: true }) });

        await loadAllData();

        updateOperationsDisplay();

        closeOperationModal();

    } catch (error) {

        console.error('Error guardando operación:', error);

        alert('Error al guardar la operación');

    }

}



function addOptionToForm() {

    addOptionToFormList();

}



function addOptionToFormList(option = null) {

    const optionsList = document.getElementById('optionsList');

    const div = document.createElement('div');

    div.className = 'option-form-item';

    if (option) div.dataset.optionId = option.id;

    

    div.innerHTML = `

        <div class="form-group">

            <label>Precio de Venta</label>

            <input type="number" class="option-sell-price" step="0.01" value="${option?.sellPrice || ''}" placeholder="NONE si no vendida">

        </div>

        <div class="form-group">

            <label>Fecha de Venta</label>

            <input type="date" class="option-sell-date" value="${option?.sellDate || ''}">

        </div>

        <div class="form-group">

            <label>Hora de Venta</label>

            <input type="time" class="option-sell-time" value="${option?.sellTime || ''}">

        </div>

        ${option ? `<button type="button" class="btn btn-danger" onclick="removeOptionFromForm(this)">Eliminar Opción</button>` : ''}

    `;

    

    optionsList.appendChild(div);

}



function removeOptionFromForm(button) {

    button.closest('.option-form-item').remove();

}



async function handleImageUpload(e) {

    const files = e.target.files;

    if (!files || files.length === 0) return;

    

    const operationId = appState.currentOperation?.id;

    if (!operationId) {

        alert('Primero guarda la operación antes de agregar imágenes');

        return;

    }

    

    for (const file of files) {

        const formData = new FormData();

        const actual = appState.operations.find(o => o.id === operationId);

        formData.append('image', nombrarFoto(file, actual, (actual.images || []).length + 1));

        

        try {

            const response = await apiFetch('/api/upload-image', {

                method: 'POST',

                body: formData

            });

            const result = await response.json();

            

            const operation = appState.operations.find(op => op.id === operationId);

            if (!operation.images) operation.images = [];

            operation.images.push(result.filename);

            

            await apiFetch(`/api/operations/${operationId}`, {

                method: 'PUT',

                headers: { 'Content-Type': 'application/json' },

                body: JSON.stringify({ images: operation.images })

            });

            

            const preview = document.getElementById('operationImagesPreview');

            const div = document.createElement('div');

            div.className = 'image-preview';

            div.innerHTML = `

                <img src="${result.path}" alt="Preview">

                <button type="button" class="remove-image" onclick="removeImage('${result.filename}', '${operationId}')">×</button>

            `;

            preview.appendChild(div);

        } catch (error) {

            console.error('Error subiendo imagen:', error);

        }

    }

}



async function handleNewOperationImageUpload(e) {

    const files = e.target.files;

    if (!files || files.length === 0) return;

    

    const preview = document.getElementById('newOperationImagesPreview');

    preview.innerHTML = '';

    

    for (const file of files) {

        const reader = new FileReader();

        reader.onload = (e) => {

            const div = document.createElement('div');

            div.className = 'image-preview';

            div.innerHTML = `<img src="${e.target.result}" alt="Preview">`;

            preview.appendChild(div);

        };

        reader.readAsDataURL(file);

    }

}



async function removeImage(filename, operationId) {

    const operation = appState.operations.find(op => op.id === operationId);

    if (operation && operation.images) {

        operation.images = operation.images.filter(img => img !== filename);

        await apiFetch(`/api/operations/${operationId}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ images: operation.images })

        });

        await loadAllData();

        populateOperationForm(operation);

    }

}



// ========== MODAL DE OPCIÓN ==========

function editOption(operationId, optionId) {

    const operation = appState.operations.find(op => op.id === operationId);

    if (operation?.bloqueada) {

        alert('Esta operación está bloqueada y no se puede editar');

        return;

    }

    

    const option = operation.opciones.find(opt => opt.id === optionId);

    

    appState.currentOption = option;

    appState.currentOperation = operation;

    

    document.getElementById('optionId').value = option.id;

    document.getElementById('optionOperationId').value = operationId;

    document.getElementById('optionSellPrice').value = option.sellPrice || '';

    document.getElementById('optionSellDate').value = option.sellDate || '';

    document.getElementById('optionSellTime').value = option.sellTime || '';

    

    updateOptionProfitDisplay();

    document.getElementById('optionModal').style.display = 'block';

}



function closeOptionModal() {

    document.getElementById('optionModal').style.display = 'none';

    appState.currentOption = null;

}



function updateOptionProfitDisplay() {

    const sellPrice = parseFloat(document.getElementById('optionSellPrice').value);

    const buyPrice = appState.currentOperation.buyPrice;

    const display = document.getElementById('optionProfitDisplay');

    const profitP = document.getElementById('optionProfitPercentage');

    

    if (sellPrice && buyPrice > 0) {

        const profit = ((sellPrice - buyPrice) / buyPrice) * 100;

        profitP.textContent = `${profit >= 0 ? '+' : ''}${profit.toFixed(2)}%`;

        profitP.className = `profit-display ${profit >= 0 ? 'positive' : 'negative'}`;

        display.style.display = 'block';

    } else {

        display.style.display = 'none';

    }

}



async function saveOption(e) {

    e.preventDefault();

    

    const optionId = document.getElementById('optionId').value;

    const operationId = document.getElementById('optionOperationId').value;

    const sellPriceValue = document.getElementById('optionSellPrice').value;

    const sellPrice = (sellPriceValue !== '' && sellPriceValue !== null && sellPriceValue !== undefined) ? parseFloat(sellPriceValue) : null;

    let sellDate = document.getElementById('optionSellDate').value || null;

    const sellTime = document.getElementById('optionSellTime').value || null;

    

    // Si se está vendiendo (tiene precio de venta) pero no se especificó fecha, usar fecha actual

    if (sellPrice !== null && sellPrice !== undefined && (!sellDate || sellDate === '')) {

        const today = new Date();

        sellDate = formatDateKey(today);

        console.log('Usando fecha actual para venta:', sellDate);

    }

    

    try {

        const response = await apiFetch(`/api/operations/${operationId}/options/${optionId}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ sellPrice, sellDate, sellTime })

        });

        

        await loadAllData();

        updateOperationsDisplay();

        closeOptionModal();

    } catch (error) {

        console.error('Error guardando opción:', error);

        alert('Error al guardar la opción');

    }

}



// ========== GESTIÓN DE ACCIONES ==========

async function addAction() {

    const input = document.getElementById('newActionInput');

    const name = input.value.trim();

    if (!name) return;

    

    try {

        await apiFetch('/api/actions', {

            method: 'POST',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ name })

        });

        await loadAllData();

        updateActionsList();

        input.value = '';

    } catch (error) {

        console.error('Error agregando acción:', error);

    }

}



async function deleteAction(name) {

    if (!confirm(`¿Eliminar la acción "${name}"?`)) return;

    

    try {

        await apiFetch(`/api/actions/${encodeURIComponent(name)}`, { method: 'DELETE' });

        await loadAllData();

        updateActionsList();

        updateOperationsDisplay();

    } catch (error) {

        console.error('Error eliminando acción:', error);

    }

}



function updateActionsList() {

    const list = document.getElementById('actionsList');

    if (!list) return;

    list.innerHTML = '';

    

    appState.actions.forEach(action => {

        const li = document.createElement('li');

        li.innerHTML = `

            <div class="item-info">

                <div class="item-name">${action}</div>

            </div>

            <button class="btn btn-danger" onclick="deleteAction('${action}')">Eliminar</button>

        `;

        list.appendChild(li);

    });

}



// ========== GESTIÓN DE ESTRATEGIAS ==========

async function addStrategy() {

    const name = document.getElementById('newStrategyName').value.trim();

    if (!name) return;

    

    const strategy = {

        name,

        author: document.getElementById('newStrategyAuthor').value.trim() || '',

        description: document.getElementById('newStrategyDescription').value.trim() || ''

    };

    

    try {

        await apiFetch('/api/strategies', {

            method: 'POST',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify(strategy)

        });

        await loadAllData();

        updateStrategiesList();

        document.getElementById('newStrategyName').value = '';

        document.getElementById('newStrategyAuthor').value = '';

        document.getElementById('newStrategyDescription').value = '';

    } catch (error) {

        console.error('Error agregando estrategia:', error);

    }

}



async function deleteStrategy(id) {

    if (!confirm('¿Eliminar esta estrategia?')) return;

    

    try {

        await apiFetch(`/api/strategies/${id}`, { method: 'DELETE' });

        await loadAllData();

        updateStrategiesList();

        updateOperationsDisplay();

    } catch (error) {

        console.error('Error eliminando estrategia:', error);

    }

}



function updateStrategiesList() {

    const list = document.getElementById('strategiesList');

    if (!list) return;

    list.innerHTML = '';

    

    appState.strategies.forEach(strategy => {

        const li = document.createElement('li');

        li.innerHTML = `

            <div class="item-info">

                <div class="item-name">${strategy.name}</div>

                <div class="item-details">

                    ${strategy.author ? `Autor: ${strategy.author} | ` : ''}

                    ${strategy.description || 'Sin descripción'}

                </div>

            </div>

            <button class="btn btn-danger" onclick="deleteStrategy('${strategy.id}')">Eliminar</button>

        `;

        list.appendChild(li);

    });

}



// ========== GESTIÓN DE CUENTA ==========

async function addAccountEntry() {

    const date = document.getElementById('accountDate').value;

    const amount = parseFloat(document.getElementById('accountAmount').value);

    const notes = document.getElementById('accountNotes').value.trim();

    

    if (!date || !amount) {

        alert('Fecha y monto son requeridos');

        return;

    }

    

    try {

        await apiFetch('/api/account-history', {

            method: 'POST',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ date, amount, notes })

        });

        await loadAllData();

        updateAccountDisplay();

        document.getElementById('accountDate').value = '';

        document.getElementById('accountAmount').value = '';

        document.getElementById('accountNotes').value = '';

    } catch (error) {

        console.error('Error agregando entrada:', error);

    }

}



async function addWithdrawal() {

    const date = document.getElementById('withdrawalDate').value;

    const amount = parseFloat(document.getElementById('withdrawalAmount').value);

    const notes = document.getElementById('withdrawalNotes').value.trim();

    

    if (!date || !amount) {

        alert('Fecha y monto son requeridos');

        return;

    }

    

    try {

        await apiFetch('/api/withdrawals', {

            method: 'POST',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ date, amount, notes })

        });

        await loadAllData();

        updateAccountDisplay();

        document.getElementById('withdrawalDate').value = '';

        document.getElementById('withdrawalAmount').value = '';

        document.getElementById('withdrawalNotes').value = '';

    } catch (error) {

        console.error('Error agregando retiro:', error);

    }

}



function updateAccountDisplay() {

    const container = document.getElementById('accountHistoryList');

    if (!container) return;

    container.innerHTML = '';

    

    let allEntries = [

        ...appState.accountHistory.map(e => ({ ...e, type: 'entry' })),

        ...appState.withdrawals.map(w => ({ ...w, type: 'withdrawal' }))

    ];

    

    allEntries.sort((a, b) => new Date(b.date) - new Date(a.date));

    

    if (allEntries.length === 0) {

        container.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 40px;">No hay movimientos registrados</p>';

        return;

    }

    

    allEntries.forEach(entry => {

        const div = document.createElement('div');

        div.className = `history-item ${entry.type === 'withdrawal' ? 'withdrawal' : 'entry'}`;

        div.innerHTML = `

            <div class="history-info">

                <div class="history-date">${formatDate(entry.date)} - ${entry.type === 'entry' ? '💰 Entrada' : '💸 Retiro'}</div>

                ${entry.notes ? `<div style="font-size: 12px; color: var(--text-secondary);">${entry.notes}</div>` : ''}

            </div>

            <div style="display: flex; gap: 10px; align-items: center;">

                <div class="history-amount ${entry.type === 'withdrawal' ? 'negative' : ''}">${entry.type === 'withdrawal' ? '-' : '+'}$${entry.amount.toFixed(2)}</div>

                <div class="history-item-actions">

                    <button class="btn btn-secondary" onclick="editHistoryEntry('${entry.id}', '${entry.type}')" title="Editar">✏️</button>

                    <button class="btn btn-danger" onclick="deleteHistoryEntry('${entry.id}', '${entry.type}')" title="Eliminar">🗑️</button>

                </div>

            </div>

        `;

        container.appendChild(div);

    });

    

    // Actualizar gráfico si existe

    if (typeof updateCapitalEvolutionChart === 'function') {

        updateCapitalEvolutionChart();

    }

}



async function editHistoryEntry(id, type) {

    const entry = type === 'entry' 

        ? appState.accountHistory.find(e => e.id === id)

        : appState.withdrawals.find(w => w.id === id);

    

    if (!entry) return;

    

    const newAmount = prompt('Nuevo monto:', entry.amount);

    if (newAmount === null) return;

    

    const newNotes = prompt('Nuevas notas:', entry.notes || '');

    if (newNotes === null) return;

    

    try {

        const endpoint = type === 'entry' ? '/api/account-history' : '/api/withdrawals';

        await apiFetch(`${endpoint}/${id}`, {

            method: 'PUT',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ amount: parseFloat(newAmount), notes: newNotes })

        });

        await loadAllData();

        updateAccountDisplay();

        if (typeof loadAccountBalance === 'function') loadAccountBalance();

    } catch (error) {

        console.error('Error editando entrada:', error);

    }

}



async function deleteHistoryEntry(id, type) {

    if (!confirm('¿Eliminar esta entrada?')) return;

    

    try {

        const endpoint = type === 'entry' ? '/api/account-history' : '/api/withdrawals';

        await apiFetch(`${endpoint}/${id}`, { method: 'DELETE' });

        await loadAllData();

        updateAccountDisplay();

        if (typeof loadAccountBalance === 'function') loadAccountBalance();

    } catch (error) {

        console.error('Error eliminando entrada:', error);

    }

}



window.editHistoryEntry = editHistoryEntry;

window.deleteHistoryEntry = deleteHistoryEntry;



// ========== ESTADÍSTICAS ==========

function updateStatistics() {

    // Implementado en advanced.js

    if (typeof window.updateStatistics === 'function') {

        window.updateStatistics();

    }

}



// ========== EXPORTAR ==========

async function exportData() {

    try {

        const exportData = {

            operations: appState.operations,

            actions: appState.actions,

            strategies: appState.strategies,

            accountHistory: appState.accountHistory,

            withdrawals: appState.withdrawals,

            preferences: appState.preferences,

            exportDate: new Date().toISOString()

        };

        

        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });

        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');

        a.href = url;

        a.download = `trading-data-${new Date().toISOString().split('T')[0]}.json`;

        document.body.appendChild(a);

        a.click();

        document.body.removeChild(a);

        URL.revokeObjectURL(url);

    } catch (error) {

        console.error('Error exportando datos:', error);

        alert('Error al exportar los datos');

    }

}



// ========== CONFIGURACIÓN ==========

function updateSettingsDisplay() {

    const dataPath = document.getElementById('dataPath');

    if (dataPath) {

        dataPath.textContent = (window.TrackerAPI && TrackerAPI.mode === 'cloud')
            ? 'Google Drive / Sheets (nube)'
            : window.location.origin + '/data';

    }

}



// ========== UTILIDADES ==========

function updateUI() {

    updateSelectOptions();

    updateOperationsDisplay();

}



function updateSelectOptions() {

    // Actualizar selectores de acciones

    const actionSelects = ['operationAction', 'newOperationAction', 'filterAction'];

    actionSelects.forEach(selectId => {

        const select = document.getElementById(selectId);

        if (!select) return;

        const currentValue = select.value;

        

        // Limpiar y reconstruir opciones

        select.innerHTML = '';

        

        // Agregar opción por defecto

        const defaultOption = document.createElement('option');

        defaultOption.value = '';

        if (selectId === 'filterAction') {

            defaultOption.textContent = 'Todas las acciones';

        } else {

            defaultOption.textContent = 'Seleccionar...';

        }

        select.appendChild(defaultOption);

        

        // Agregar acciones

        appState.actions.forEach(action => {

            const option = document.createElement('option');

            option.value = action;

            option.textContent = action;

            select.appendChild(option);

        });

        

        // Restaurar valor anterior si existe y es válido

        if (currentValue && appState.actions.includes(currentValue)) {

            select.value = currentValue;

        }

    });

    

    // Actualizar selectores de estrategias

    const strategySelects = ['operationStrategy', 'newOperationStrategy', 'filterStrategy'];

    strategySelects.forEach(selectId => {

        const select = document.getElementById(selectId);

        if (!select) return;

        const currentValue = select.value;

        

        // Limpiar y reconstruir opciones

        select.innerHTML = '';

        

        // Agregar opción por defecto

        const defaultOption = document.createElement('option');

        defaultOption.value = '';

        if (selectId === 'filterStrategy') {

            defaultOption.textContent = 'Todas las estrategias';

        } else {

            defaultOption.textContent = 'Sin estrategia';

        }

        select.appendChild(defaultOption);

        

        // Agregar estrategias

        appState.strategies.forEach(strategy => {

            const option = document.createElement('option');

            option.value = strategy.name;

            option.textContent = strategy.name;

            select.appendChild(option);

        });

        

        // Restaurar valor anterior si existe y es válido

        if (currentValue) {

            const strategyExists = appState.strategies.some(s => s.name === currentValue);

            if (strategyExists) {

                select.value = currentValue;

            }

        }

    });

}



async function changeTheme() {

    // Obtener el tema del selector que fue cambiado

    const themeSelector = document.getElementById('themeSelector');

    const settingsTheme = document.getElementById('settingsTheme');

    

    let theme = null;

    let sourceSelector = null;

    

    // Determinar qué selector fue el que cambió

    if (themeSelector && document.activeElement === themeSelector) {

        theme = themeSelector.value;

        sourceSelector = 'themeSelector';

    } else if (settingsTheme && document.activeElement === settingsTheme) {

        theme = settingsTheme.value;

        sourceSelector = 'settingsTheme';

    } else {

        // Si no se puede determinar, usar el valor de cualquiera que tenga valor

        theme = themeSelector?.value || settingsTheme?.value;

    }

    

    if (!theme) return;

    

    // Si es tema personalizado, no hacer nada aquí (se maneja en advanced.js)

    if (theme === 'custom') {

        return;

    }

    

    // Aplicar tema

    if (theme === 'default') {

        document.documentElement.removeAttribute('data-theme');

    } else {

        document.documentElement.setAttribute('data-theme', theme);

    }

    

    // Guardar preferencias

    const preferences = { ...appState.preferences, theme };

    if (theme !== 'custom') {

        preferences.customTheme = null;

    }

    

    await apiFetch('/api/preferences', {

        method: 'PUT',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(preferences)

    });

    appState.preferences = preferences;

    

    // Sincronizar ambos selectores

    if (themeSelector) themeSelector.value = theme;

    if (settingsTheme) settingsTheme.value = theme;

}



function formatDate(dateString) {

    if (!dateString) return '';

    const date = new Date(dateString + 'T00:00:00');

    return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });

}



function setTodayDates() {

    const today = formatDateKey(new Date());

    ['operationBuyDate', 'newOperationBuyDate', 'accountDate', 'withdrawalDate'].forEach(id => {

        const el = document.getElementById(id);

        if (el) el.value = today;

    });

}



function getMaxProfitPercentage(operation) {

    if (!operation.opciones || operation.opciones.length === 0) return null;

    const profits = operation.opciones

        .filter(o => o.profitPercentage !== null)

        .map(o => o.profitPercentage);

    return profits.length > 0 ? Math.max(...profits) : null;

}



function getMinProfitPercentage(operation) {

    if (!operation.opciones || operation.opciones.length === 0) return null;

    const profits = operation.opciones

        .filter(o => o.profitPercentage !== null)

        .map(o => o.profitPercentage);

    return profits.length > 0 ? Math.min(...profits) : null;

}



// Funciones globales para onclick

window.editOperation = openOperationModal;

window.deleteOperation = async (id) => {

    const operation = appState.operations.find(op => op.id === id);

    if (operation?.bloqueada) {

        alert('Esta operación está bloqueada y no se puede eliminar');

        return;

    }

    

    if (!confirm('¿Eliminar esta operación?')) return;

    try {

        await apiFetch(`/api/operations/${id}`, { method: 'DELETE' });

        await loadAllData();

        updateOperationsDisplay();

    } catch (error) {

        console.error('Error eliminando operación:', error);

    }

};

window.editOption = editOption;

window.removeImage = removeImage;

window.removeOptionFromForm = removeOptionFromForm;

window.deleteAction = deleteAction;

window.deleteStrategy = deleteStrategy;

window.toggleLock = toggleLock;

window.openColorModal = openColorModal;

window.showDetails = showDetails;



// ========== CALENDARIO DE RENDIMIENTO ==========

function setupCalendar() {

    console.log('Configurando calendario...');

    

    // Configurar event listeners del calendario

    document.getElementById('prevMonth')?.addEventListener('click', previousMonth);

    document.getElementById('nextMonth')?.addEventListener('click', nextMonth);

    document.getElementById('todayBtn')?.addEventListener('click', goToToday);

    document.getElementById('monthSelector')?.addEventListener('change', onMonthChange);

    document.getElementById('yearSelector')?.addEventListener('change', onYearChange);

    document.getElementById('clearRange')?.addEventListener('click', clearRangeSelection);

    

    // Configurar selector de año

    populateYearSelector();

    

    // Procesar datos de operaciones

    processCalendarData();

}



function populateYearSelector() {

    const yearSelector = document.getElementById('yearSelector');

    if (!yearSelector) return;

    

    const currentYear = new Date().getFullYear();

    const startYear = currentYear - 5;

    const endYear = currentYear + 5;

    

    yearSelector.innerHTML = '';

    for (let year = startYear; year <= endYear; year++) {

        const option = document.createElement('option');

        option.value = year;

        option.textContent = year;

        if (year === currentYear) option.selected = true;

        yearSelector.appendChild(option);

    }

}



function processCalendarData() {

    // Limpiar datos anteriores

    appState.calendar.dailyData.clear();

    

    // Procesar cada operación

    appState.operations.forEach(operation => {

        if (!operation.opciones) return;

        

        operation.opciones.forEach(option => {

            if (option.status !== 'Vendida' || !option.sellDate) return;

            

            // Usar directamente el string de fecha para evitar problemas de zona horaria

            const dateKey = option.sellDate;

            

            if (!appState.calendar.dailyData.has(dateKey)) {

                appState.calendar.dailyData.set(dateKey, {

                    total: 0,

                    trades: 0,

                    profit: 0,

                    loss: 0,

                    operations: []

                });

            }

            

            const dayData = appState.calendar.dailyData.get(dateKey);

            

            // Calcular profit usando profitPercentage si está disponible

            let profit;

            if (option.profitPercentage !== null && option.profitPercentage !== undefined) {

                profit = (operation.precioCompra * option.profitPercentage) / 100 * MULTIPLICADOR_CONTRATO;

                console.log(`Profit calculado para ${operation.accion}: ${profit} (precio: ${operation.precioCompra}, percentage: ${option.profitPercentage}%)`);

            } else {

                profit = (option.sellPrice - operation.precioCompra) * MULTIPLICADOR_CONTRATO;

                console.log(`Profit calculado (sellPrice) para ${operation.accion}: ${profit} (sellPrice: ${option.sellPrice}, precio: ${operation.precioCompra})`);

            }

            

            dayData.total += profit;

            dayData.trades++;

            dayData.operations.push({

                operation: operation,

                option: option,

                profit: profit,

                profitPercentage: option.profitPercentage

            });

            

            if (profit > 0) {

                dayData.profit += profit;

            } else {

                dayData.loss += Math.abs(profit);

            }

        });

    });

}



// Acciones que cubre cada contrato. Pon 1 si anotas el precio total del contrato.
const MULTIPLICADOR_CONTRATO = 100;

function formatDateKey(date) {

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

}



function updateCalendarDisplay() {

    console.log('Actualizando display del calendario...');

    

    processCalendarData();

    updateMonthYearDisplay();

    renderCalendarGrid();

    updateRangeSummary();

}



function updateMonthYearDisplay() {

    const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 

                       'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

    

    document.getElementById('currentMonth').textContent = 

        `${monthNames[appState.calendar.currentMonth]} ${appState.calendar.currentYear}`;

    

    document.getElementById('monthSelector').value = appState.calendar.currentMonth;

    document.getElementById('yearSelector').value = appState.calendar.currentYear;

}



function renderCalendarGrid() {

    const grid = document.getElementById('calendarGrid');

    if (!grid) return;

    

    grid.innerHTML = '';

    

    const firstDay = new Date(appState.calendar.currentYear, appState.calendar.currentMonth, 1);

    const lastDay = new Date(appState.calendar.currentYear, appState.calendar.currentMonth + 1, 0);

    const startDate = new Date(firstDay);

    startDate.setDate(startDate.getDate() - firstDay.getDay());

    

    const endDate = new Date(lastDay);

    endDate.setDate(endDate.getDate() + (6 - lastDay.getDay()));

    

    const currentMonth = appState.calendar.currentMonth;

    const today = new Date();

    const todayKey = formatDateKey(today);

    

    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {

        const dateKey = formatDateKey(date);

        const isCurrentMonth = date.getMonth() === currentMonth;

        const isToday = dateKey === todayKey;

        const dayData = appState.calendar.dailyData.get(dateKey);

        

        const dayElement = createCalendarDay(date, dayData, isCurrentMonth, isToday);

        grid.appendChild(dayElement);

    }

}



function createCalendarDay(date, dayData, isCurrentMonth, isToday) {

    const dayElement = document.createElement('div');

    dayElement.className = 'calendar-day';

    dayElement.dataset.date = formatDateKey(date);

    

    if (!isCurrentMonth) {

        dayElement.classList.add('other-month');

    }

    

    if (isToday) {

        dayElement.classList.add('today');

    }

    

    const dayNumber = document.createElement('div');

    dayNumber.className = 'calendar-day-number';

    dayNumber.textContent = date.getDate();

    dayElement.appendChild(dayNumber);

    

    if (dayData && dayData.trades > 0) {

        const amountElement = document.createElement('div');

        amountElement.className = 'calendar-day-amount';

        amountElement.textContent = `$${Math.abs(dayData.total).toFixed(0)}`;

        dayElement.appendChild(amountElement);

        

        if (dayData.total > 0) {

            dayElement.classList.add('profit');

        } else if (dayData.total < 0) {

            dayElement.classList.add('loss');

        }

    } else if (isCurrentMonth) {

        dayElement.classList.add('no-trades');

    }

    

    // Event listeners para selección de rango

    dayElement.addEventListener('mousedown', onCalendarDayMouseDown);

    dayElement.addEventListener('mouseenter', onCalendarDayMouseEnter);

    dayElement.addEventListener('mouseup', onCalendarDayMouseUp);

    dayElement.addEventListener('click', onCalendarDayClick);

    

    return dayElement;

}



// Event handlers para selección de rango

let isMouseDown = false;



function onCalendarDayMouseDown(e) {

    e.preventDefault();

    isMouseDown = true;

    appState.calendar.isSelecting = true;

    appState.calendar.startDate = e.currentTarget.dataset.date;

    appState.calendar.endDate = e.currentTarget.dataset.date;

    

    clearRangeSelection();

    highlightRange(appState.calendar.startDate, appState.calendar.endDate);

}



function onCalendarDayMouseEnter(e) {

    if (!isMouseDown || !appState.calendar.isSelecting) return;

    

    appState.calendar.endDate = e.currentTarget.dataset.date;

    clearRangeSelection();

    highlightRange(appState.calendar.startDate, appState.calendar.endDate);

}



function onCalendarDayMouseUp(e) {

    if (!appState.calendar.isSelecting) return;

    

    isMouseDown = false;

    appState.calendar.isSelecting = false;

    

    if (appState.calendar.startDate && appState.calendar.endDate) {

        appState.calendar.selectedRange = {

            start: appState.calendar.startDate,

            end: appState.calendar.endDate

        };

        updateRangeSummary();

    }

}



function onCalendarDayClick(e) {

    // Solo procesar click si no fue parte de una selección de rango

    if (appState.calendar.isSelecting) return;

    

    const dateKey = e.currentTarget.dataset.date;

    showDayDetails(dateKey);

}



function highlightRange(startDate, endDate) {

    const days = document.querySelectorAll('.calendar-day');

    

    days.forEach(day => {

        const dayDate = day.dataset.date;

        if (isDateInRange(dayDate, startDate, endDate)) {

            day.classList.add('selected-range');

            if (dayDate === startDate) day.classList.add('range-start');

            if (dayDate === endDate) day.classList.add('range-end');

        }

    });

}



function isDateInRange(date, start, end) {

    const dateObj = new Date(date + 'T00:00:00');

    const startObj = new Date((start < end ? start : end) + 'T00:00:00');

    const endObj = new Date((start < end ? end : start) + 'T00:00:00');

    

    return dateObj >= startObj && dateObj <= endObj;

}



function clearRangeSelection() {

    const days = document.querySelectorAll('.calendar-day');

    days.forEach(day => {

        day.classList.remove('selected-range', 'range-start', 'range-end');

    });

    

    appState.calendar.selectedRange = null;

    updateRangeSummary();

}



function updateRangeSummary() {

    const summaryPanel = document.getElementById('rangeSummary');

    if (!summaryPanel) return;

    

    if (!appState.calendar.selectedRange) {

        summaryPanel.style.display = 'none';

        return;

    }

    

    summaryPanel.style.display = 'block';

    

    const { start, end } = appState.calendar.selectedRange;

    const startDate = new Date((start < end ? start : end) + 'T00:00:00');

    const endDate = new Date((start < end ? end : start) + 'T00:00:00');

    

    let totalProfit = 0;

    let totalTrades = 0;

    let daysInRange = 0;

    

    // Iterar sobre cada día en el rango

    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {

        const dateKey = formatDateKey(date);

        const dayData = appState.calendar.dailyData.get(dateKey);

        

        if (dayData) {

            totalProfit += dayData.total;

            totalTrades += dayData.trades;

        }

        daysInRange++;

    }

    

    // Actualizar panel de resumen

    document.getElementById('rangeTotal').textContent = `$${totalProfit.toFixed(2)}`;

    document.getElementById('rangeTotal').className = `stat-value ${totalProfit >= 0 ? 'positive' : 'negative'}`;

    

    document.getElementById('rangeTrades').textContent = totalTrades;

    document.getElementById('rangeDays').textContent = daysInRange;

    

    const averageDaily = daysInRange > 0 ? totalProfit / daysInRange : 0;

    document.getElementById('rangeAverage').textContent = `$${averageDaily.toFixed(2)}`;

    document.getElementById('rangeAverage').className = `stat-value ${averageDaily >= 0 ? 'positive' : 'negative'}`;

}



// Navegación del calendario

function previousMonth() {

    appState.calendar.currentMonth--;

    if (appState.calendar.currentMonth < 0) {

        appState.calendar.currentMonth = 11;

        appState.calendar.currentYear--;

    }

    updateCalendarDisplay();

}



function nextMonth() {

    appState.calendar.currentMonth++;

    if (appState.calendar.currentMonth > 11) {

        appState.calendar.currentMonth = 0;

        appState.calendar.currentYear++;

    }

    updateCalendarDisplay();

}



function goToToday() {

    const today = new Date();

    appState.calendar.currentMonth = today.getMonth();

    appState.calendar.currentYear = today.getFullYear();

    updateCalendarDisplay();

}



function onMonthChange(e) {

    appState.calendar.currentMonth = parseInt(e.target.value);

    updateCalendarDisplay();

}



function onYearChange(e) {

    appState.calendar.currentYear = parseInt(e.target.value);

    updateCalendarDisplay();

}



// Modal de detalles del día

function showDayDetails(dateKey) {

    const dayData = appState.calendar.dailyData.get(dateKey);

    if (!dayData || dayData.trades === 0) {

        alert('No hay operaciones registradas para este día.');

        return;

    }

    

    const modal = document.getElementById('dayDetailsModal');

    const title = document.getElementById('dayDetailsTitle');

    const content = document.getElementById('dayDetailsContent');

    

    const date = new Date(dateKey + 'T00:00:00');

    const dateFormatted = date.toLocaleDateString('es-ES', {

        weekday: 'long',

        year: 'numeric',

        month: 'long',

        day: 'numeric'

    });

    

    title.textContent = `Resumen del Día - ${dateFormatted}`;

    

    let html = `

        <div class="day-summary" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 20px;">

            <div class="stat-item">

                <span class="stat-label">Resultado Total:</span>

                <span class="stat-value ${dayData.total >= 0 ? 'positive' : 'negative'}">$${dayData.total.toFixed(2)}</span>

            </div>

            <div class="stat-item">

                <span class="stat-label">Total de Trades:</span>

                <span class="stat-value">${dayData.trades}</span>

            </div>

            <div class="stat-item">

                <span class="stat-label">Ganancias:</span>

                <span class="stat-value positive">$${dayData.profit.toFixed(2)}</span>

            </div>

            <div class="stat-item">

                <span class="stat-label">Pérdidas:</span>

                <span class="stat-value negative">$${dayData.loss.toFixed(2)}</span>

            </div>

            <div class="stat-item">

                <span class="stat-label">Trades Ganadores:</span>

                <span class="stat-value">${dayData.operations.filter(op => op.profit > 0).length}</span>

            </div>

            <div class="stat-item">

                <span class="stat-label">Trades Perdedores:</span>

                <span class="stat-value">${dayData.operations.filter(op => op.profit < 0).length}</span>

            </div>

        </div>

        <h3 style="margin-bottom: 16px; color: var(--text-color);">📋 Detalle de Operaciones</h3>

        <div class="day-details-list">

    `;

    

    dayData.operations.forEach((op, index) => {

        const profitClass = op.profit >= 0 ? 'positive' : 'negative';

        const operation = op.operation;

        

        html += `

            <div class="day-trade-item ${profitClass}">

                <div class="day-trade-header">

                    <div class="day-trade-title">

                        ${operation.accion} - ${operation.tipoOpcion}

                    </div>

                    <div class="day-trade-result ${profitClass}">

                        ${op.profit >= 0 ? '+' : ''}$${op.profit.toFixed(2)} (${op.profitPercentage?.toFixed(2) || '0.00'}%)

                    </div>

                </div>

                <div class="day-trade-details">

                    <div>💰 Compra: $${operation.precioCompra}</div>

                    <div>💸 Venta: $${op.option.sellPrice}</div>

                    <div>📊 Estrategia: ${operation.estrategia?.nombre || 'Sin estrategia'}</div>

                    <div>📅 Fecha Venta: ${formatDate(op.option.sellDate)}</div>

                </div>

            </div>

        `;

    });

    

    html += '</div>';

    content.innerHTML = html;

    modal.style.display = 'block';

}



// Event listeners globales

document.addEventListener('mouseup', () => {

    if (appState.calendar.isSelecting) {

        isMouseDown = false;

        appState.calendar.isSelecting = false;

        

        if (appState.calendar.startDate && appState.calendar.endDate) {

            appState.calendar.selectedRange = {

                start: appState.calendar.startDate,

                end: appState.calendar.endDate

            };

            updateRangeSummary();

        }

    }

});



document.addEventListener('mouseleave', () => {

    if (appState.calendar.isSelecting) {

        isMouseDown = false;

        appState.calendar.isSelecting = false;

    }

});



// Cerrar modal de detalles del día

document.addEventListener('click', (e) => {

    if (e.target.classList.contains('close') || e.target.id === 'dayDetailsModal') {

        document.getElementById('dayDetailsModal').style.display = 'none';

    }

});

