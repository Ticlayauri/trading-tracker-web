// ========== ESTADÍSTICAS AVANZADAS ==========
let chartInstances = {
    profitLoss: null,
    profitByAction: null,
    profitByStrategy: null,
    capitalEvolution: null
};

let statisticsData = null;

// Funciones helper
function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
}

function sortOperations(operations, sortBy) {
    const [field, direction] = sortBy.split('-');
    const sorted = [...operations];
    
    sorted.sort((a, b) => {
        let aVal, bVal;
        
        switch(field) {
            case 'buyDate':
                aVal = new Date(a.fechaCompra || a.buyDate);
                bVal = new Date(b.fechaCompra || b.buyDate);
                return direction === 'asc' ? aVal - bVal : bVal - aVal;
            case 'profit':
                aVal = getMaxProfitPercentage(a);
                bVal = getMaxProfitPercentage(b);
                if (aVal === null && bVal === null) return 0;
                if (aVal === null) return 1;
                if (bVal === null) return -1;
                return direction === 'asc' ? aVal - bVal : bVal - aVal;
            default:
                return 0;
        }
    });
    
    return sorted;
}

function getMaxProfitPercentage(operation) {
    if (!operation.opciones && !operation.options) return null;
    const options = operation.opciones || operation.options;
    const profits = options
        .filter(o => o.profitPercentage !== null)
        .map(o => o.profitPercentage);
    return profits.length > 0 ? Math.max(...profits) : null;
}

async function updateStatistics() {
    try {
        statisticsData = await apiFetch('/api/statistics').then(r => r.json());
        
        // Actualizar tarjetas de estadísticas
        document.getElementById('statTotalOptions').textContent = statisticsData.totalOptions || 0;
        document.getElementById('statSoldOptions').textContent = statisticsData.soldOptions || 0;
        document.getElementById('statProfitable').textContent = statisticsData.profitableOptions || 0;
        document.getElementById('statLoss').textContent = statisticsData.lossOptions || 0;
        
        // Actualizar gráficos
        updateCharts();
        
        // Actualizar mejores y peores rendimientos
        updatePerformanceLists();
    } catch (error) {
        console.error('Error cargando estadísticas:', error);
    }
}

function updateCharts() {
    const chartType = document.getElementById('statChartType')?.value || 'bar';
    
    updateProfitLossChart(chartType);
    updateProfitByActionChart(chartType);
    updateProfitByStrategyChart(chartType);
}

function updateProfitLossChart(type) {
    const ctx = document.getElementById('profitLossChart');
    if (!ctx) return;
    
    if (chartInstances.profitLoss) {
        chartInstances.profitLoss.destroy();
    }
    
    const data = statisticsData;
    chartInstances.profitLoss = new Chart(ctx, {
        type: type === 'pie' ? 'pie' : type === 'line' ? 'line' : 'bar',
        data: {
            labels: ['Con Ganancia', 'Con Pérdida'],
            datasets: [{
                label: 'Opciones',
                data: [data.profitableOptions || 0, data.lossOptions || 0],
                backgroundColor: ['#2ecc71', '#e74c3c'],
                borderColor: ['#27ae60', '#c0392b'],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top',
                },
                title: {
                    display: false
                }
            }
        }
    });
}

function updateProfitByActionChart(type) {
    const ctx = document.getElementById('profitByActionChart');
    if (!ctx) return;
    
    if (chartInstances.profitByAction) {
        chartInstances.profitByAction.destroy();
    }
    
    const byAction = statisticsData.byAction || [];
    const labels = byAction.map(a => a.accion || a.action);
    const profits = byAction.map(a => a.averageProfit);
    
    chartInstances.profitByAction = new Chart(ctx, {
        type: type === 'pie' ? 'pie' : type === 'line' ? 'line' : 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Ganancia Promedio (%)',
                data: profits,
                backgroundColor: profits.map(p => p >= 0 ? '#2ecc71' : '#e74c3c'),
                borderColor: profits.map(p => p >= 0 ? '#27ae60' : '#c0392b'),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top',
                }
            }
        }
    });
}

function updateProfitByStrategyChart(type) {
    const ctx = document.getElementById('profitByStrategyChart');
    if (!ctx) return;
    
    if (chartInstances.profitByStrategy) {
        chartInstances.profitByStrategy.destroy();
    }
    
    const byStrategy = statisticsData.byStrategy || [];
    const labels = byStrategy.map(s => s.strategy);
    const profits = byStrategy.map(s => s.averageProfit);
    
    chartInstances.profitByStrategy = new Chart(ctx, {
        type: type === 'pie' ? 'pie' : type === 'line' ? 'line' : 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Ganancia Promedio (%)',
                data: profits,
                backgroundColor: profits.map(p => p >= 0 ? '#2ecc71' : '#e74c3c'),
                borderColor: profits.map(p => p >= 0 ? '#27ae60' : '#c0392b'),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top',
                }
            }
        }
    });
}

function updatePerformanceLists() {
    const bestContainer = document.getElementById('bestPerformances');
    const worstContainer = document.getElementById('worstPerformances');
    
    if (bestContainer) {
        bestContainer.innerHTML = '';
        const best = statisticsData.bestPerformances || [];
        best.slice(0, 5).forEach(perf => {
            const div = document.createElement('div');
            div.className = `performance-item ${perf.profitPercentage >= 0 ? 'positive' : 'negative'}`;
            div.innerHTML = `
                <span>${perf.operation.accion || perf.operation.action} - ${perf.operation.tipoOpcion || perf.operation.type}: ${perf.profitPercentage >= 0 ? '+' : ''}${perf.profitPercentage.toFixed(2)}%</span>
            `;
            bestContainer.appendChild(div);
        });
        if (best.length === 0) {
            bestContainer.innerHTML = '<p style="color: var(--text-secondary);">No hay datos disponibles</p>';
        }
    }
    
    if (worstContainer) {
        worstContainer.innerHTML = '';
        const worst = statisticsData.worstPerformances || [];
        worst.slice(0, 5).forEach(perf => {
            const div = document.createElement('div');
            div.className = `performance-item ${perf.profitPercentage >= 0 ? 'positive' : 'negative'}`;
            div.innerHTML = `
                <span>${perf.operation.accion || perf.operation.action} - ${perf.operation.tipoOpcion || perf.operation.type}: ${perf.profitPercentage >= 0 ? '+' : ''}${perf.profitPercentage.toFixed(2)}%</span>
            `;
            worstContainer.appendChild(div);
        });
        if (worst.length === 0) {
            worstContainer.innerHTML = '<p style="color: var(--text-secondary);">No hay datos disponibles</p>';
        }
    }
}

// ========== HISTORIAL DE CUENTA MEJORADO ==========
let accountBalance = { currentAmount: 0, locked: false };
let accountDateFilter = { from: null, to: null };

async function loadAccountBalance() {
    try {
        accountBalance = await apiFetch('/api/account-balance').then(r => r.json());
        document.getElementById('currentBalance').value = accountBalance.currentAmount || 0;
        document.getElementById('currentBalance').readOnly = accountBalance.bloqueada || accountBalance.locked;
        updateBalanceLockButton();
    } catch (error) {
        console.error('Error cargando saldo:', error);
    }
}

function updateBalanceLockButton() {
    const btn = document.getElementById('btnToggleBalanceLock');
    if (btn) {
        btn.textContent = accountBalance.bloqueada || accountBalance.locked ? '🔒' : '🔓';
        btn.title = accountBalance.bloqueada || accountBalance.locked ? 'Desbloquear' : 'Bloquear';
    }
    const saveBtn = document.getElementById('btnSaveBalance');
    if (saveBtn) {
        saveBtn.style.display = accountBalance.bloqueada || accountBalance.locked ? 'none' : 'inline-block';
    }
}

async function toggleBalanceLock() {
    try {
        accountBalance.bloqueada = !accountBalance.bloqueada;
        accountBalance.locked = accountBalance.bloqueada;
        await apiFetch('/api/account-balance', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bloqueada: accountBalance.bloqueada, locked: accountBalance.locked })
        });
        document.getElementById('currentBalance').readOnly = accountBalance.bloqueada || accountBalance.locked;
        updateBalanceLockButton();
    } catch (error) {
        console.error('Error cambiando bloqueo:', error);
    }
}

async function saveBalance() {
    const amount = parseFloat(document.getElementById('currentBalance').value);
    if (isNaN(amount)) {
        alert('Ingresa un monto válido');
        return;
    }
    
    try {
        await apiFetch('/api/account-balance', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentAmount: amount })
        });
        accountBalance.currentAmount = amount;
        alert('Saldo guardado exitosamente');
    } catch (error) {
        console.error('Error guardando saldo:', error);
        alert('Error al guardar el saldo');
    }
}

function updateAccountSummary() {
    const stats = statisticsData;
    if (!stats) return;
    
    // Mejor y peor acción
    const byAction = stats.byAction || [];
    if (byAction.length > 0) {
        const sorted = [...byAction].sort((a, b) => b.averageProfit - a.averageProfit);
        const best = sorted[0];
        const worst = sorted[sorted.length - 1];
        
        const bestActions = sorted.filter(a => a.averageProfit === best.averageProfit);
        const worstActions = sorted.filter(a => a.averageProfit === worst.averageProfit);
        
        document.getElementById('bestAction').textContent = bestActions.map(a => a.accion || a.action).join(', ') || '-';
        document.getElementById('worstAction').textContent = worstActions.map(a => a.accion || a.action).join(', ') || '-';
    }
    
    // Mejor y peor estrategia
    const byStrategy = stats.byStrategy || [];
    if (byStrategy.length > 0) {
        const sorted = [...byStrategy].sort((a, b) => b.averageProfit - a.averageProfit);
        const best = sorted[0];
        const worst = sorted[sorted.length - 1];
        
        const bestStrategies = sorted.filter(s => s.averageProfit === best.averageProfit);
        const worstStrategies = sorted.filter(s => s.averageProfit === worst.averageProfit);
        
        document.getElementById('bestStrategy').textContent = bestStrategies.map(s => s.strategy).join(', ') || '-';
        document.getElementById('worstStrategy').textContent = worstStrategies.map(s => s.strategy).join(', ') || '-';
    }
}

function updateCapitalEvolutionChart() {
    const ctx = document.getElementById('capitalEvolutionChart');
    if (!ctx) return;
    
    const history = appState.accountHistory || [];
    const withdrawals = appState.withdrawals || [];
    
    // Si no hay historial manual, calcular basado en operaciones
    let allEntries = [];
    
    if (history.length === 0) {
        // Calcular evolución basada en operaciones vendidas
        const operationEntries = [];
        appState.operations.forEach(operation => {
            if (operation.opciones) {
                operation.opciones.forEach(option => {
                    if (option.status === 'Vendida' && option.sellDate) {
                        const profit = option.profitPercentage !== null && option.profitPercentage !== undefined 
                            ? (operation.precioCompra * option.profitPercentage) / 100 * MULTIPLICADOR_CONTRATO
                            : (option.sellPrice - operation.precioCompra) * MULTIPLICADOR_CONTRATO;
                        
                        operationEntries.push({
                            date: option.sellDate,
                            amount: Math.abs(profit),
                            type: profit > 0 ? 'entry' : 'withdrawal',
                            description: `${operation.accion} - ${operation.tipoOpcion}`,
                            profit: profit
                        });
                    }
                });
            }
        });
        
        allEntries = operationEntries.sort((a, b) => new Date(a.date) - new Date(b.date));
    } else {
        // Usar historial manual
        allEntries = [
            ...history.map(h => ({ ...h, type: 'entry', date: h.date })),
            ...withdrawals.map(w => ({ ...w, type: 'withdrawal', date: w.date }))
        ].sort((a, b) => new Date(a.date) - new Date(b.date));
    }
    
    // Filtrar por rango de fechas si está configurado
    let filtered = allEntries;
    if (accountDateFilter.from) {
        filtered = filtered.filter(e => new Date(e.date) >= new Date(accountDateFilter.from));
    }
    if (accountDateFilter.to) {
        filtered = filtered.filter(e => new Date(e.date) <= new Date(accountDateFilter.to));
    }
    
    // Calcular evolución del capital
    let currentAmount = accountBalance.currentAmount || 300; // Usar 300 como base si no hay saldo
    const evolution = [];
    const labels = [];
    
    // Añadir punto inicial
    evolution.push(currentAmount);
    labels.push('Inicio');
    
    // Calcular evolución
    filtered.forEach(entry => {
        if (entry.type === 'entry') {
            currentAmount += entry.amount;
        } else {
            currentAmount -= entry.amount;
        }
        evolution.push(currentAmount);
        labels.push(formatDate(entry.date));
    });
    
    if (chartInstances.capitalEvolution) {
        chartInstances.capitalEvolution.destroy();
    }
    
    chartInstances.capitalEvolution = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Evolución del Capital',
                data: evolution,
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        color: '#333'
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        color: '#666',
                        callback: function(value) {
                            return '$' + value.toFixed(0);
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.1)'
                    }
                },
                x: {
                    ticks: {
                        color: '#666'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.1)'
                    }
                }
            }
        }
    });
}

// ========== HISTORIAL DE CUENTA MEJORADO ==========
function filterAccountHistory() {
    accountDateFilter.from = document.getElementById('accountDateFrom').value || null;
    accountDateFilter.to = document.getElementById('accountDateTo').value || null;
    updateAccountDisplay();
}

function resetAccountFilter() {
    accountDateFilter = { from: null, to: null };
    document.getElementById('accountDateFrom').value = '';
    document.getElementById('accountDateTo').value = '';
    updateAccountDisplay();
}

// ========== EXPORTACIÓN A PDF Y EXCEL ==========
async function exportOperationsPDF() {
    const view = document.getElementById('exportOperationsView').value;
    const sort = document.getElementById('exportOperationsSort').value;
    const dateFrom = document.getElementById('exportDateFrom').value;
    const dateTo = document.getElementById('exportDateTo').value;
    
    let operations = [...appState.operations];
    
    // Filtrar por fechas
    if (dateFrom) {
        operations = operations.filter(op => new Date(op.fechaCompra || op.buyDate) >= new Date(dateFrom));
    }
    if (dateTo) {
        operations = operations.filter(op => new Date(op.fechaCompra || op.buyDate) <= new Date(dateTo));
    }
    
    // Ordenar
    operations = sortOperations(operations, sort);
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text('Operaciones de Trading', 14, 20);
    doc.setFontSize(12);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}`, 14, 30);
    
    let y = 40;
    operations.forEach((op, idx) => {
        if (y > 270) {
            doc.addPage();
            y = 20;
        }
        
        doc.setFontSize(14);
        doc.text(`${idx + 1}. ${op.accion || op.action} - ${op.tipoOpcion || op.type}`, 14, y);
        y += 7;
        
        doc.setFontSize(10);
        doc.text(`Fecha: ${formatDate(op.fechaCompra || op.buyDate)} | Precio: $${op.precioCompra || op.buyPrice}`, 14, y);
        y += 5;
        
        if (op.estrategia?.nombre || op.strategy) {
            doc.text(`Estrategia: ${op.estrategia?.nombre || op.strategy}`, 14, y);
            y += 5;
        }
        
        if (op.opciones || op.options) {
            const options = op.opciones || op.options;
            doc.text(`Opciones: ${options.length}`, 14, y);
            y += 5;
        }
        
        y += 5;
    });
    
    doc.save(`operaciones-${new Date().toISOString().split('T')[0]}.pdf`);
}

async function exportOperationsExcel() {
    const view = document.getElementById('exportOperationsView').value;
    const sort = document.getElementById('exportOperationsSort').value;
    const dateFrom = document.getElementById('exportDateFrom').value;
    const dateTo = document.getElementById('exportDateTo').value;
    
    let operations = [...appState.operations];
    
    if (dateFrom) {
        operations = operations.filter(op => new Date(op.fechaCompra || op.buyDate) >= new Date(dateFrom));
    }
    if (dateTo) {
        operations = operations.filter(op => new Date(op.fechaCompra || op.buyDate) <= new Date(dateTo));
    }
    
    operations = sortOperations(operations, sort);
    
    const data = operations.map(op => ({
        'Acción': op.accion || op.action,
        'Tipo': op.tipoOpcion || op.type,
        'Fecha Compra': op.fechaCompra || op.buyDate,
        'Precio Compra': op.precioCompra || op.buyPrice,
        'Estrategia': (op.estrategia?.nombre || op.strategy) || '',
        'Opciones': (op.opciones || op.options)?.length || 0,
        'Comentarios': op.comentario || op.comments || ''
    }));
    
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Operaciones');
    XLSX.writeFile(wb, `operaciones-${new Date().toISOString().split('T')[0]}.xlsx`);
}

async function exportStatsPDF() {
    if (!statisticsData) {
        await updateStatistics();
    }
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text('Estadísticas de Trading', 14, 20);
    doc.setFontSize(12);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}`, 14, 30);
    
    let y = 40;
    doc.setFontSize(14);
    doc.text('Resumen', 14, y);
    y += 10;
    
    doc.setFontSize(10);
    doc.text(`Total Opciones: ${statisticsData.totalOptions}`, 14, y);
    y += 5;
    doc.text(`Opciones Vendidas: ${statisticsData.soldOptions}`, 14, y);
    y += 5;
    doc.text(`Con Ganancia: ${statisticsData.profitableOptions}`, 14, y);
    y += 5;
    doc.text(`Con Pérdida: ${statisticsData.lossOptions}`, 14, y);
    y += 10;
    
    doc.setFontSize(14);
    doc.text('Por Acción', 14, y);
    y += 10;
    
    statisticsData.byAction.forEach(action => {
        if (y > 270) {
            doc.addPage();
            y = 20;
        }
        doc.setFontSize(10);
        doc.text(`${action.accion || action.action}: ${action.averageProfit.toFixed(2)}% (${action.count} opciones)`, 14, y);
        y += 5;
    });
    
    doc.save(`estadisticas-${new Date().toISOString().split('T')[0]}.pdf`);
}

async function exportStatsExcel() {
    if (!statisticsData) {
        await updateStatistics();
    }
    
    const data = [
        ['Métrica', 'Valor'],
        ['Total Opciones', statisticsData.totalOptions],
        ['Opciones Vendidas', statisticsData.soldOptions],
        ['Con Ganancia', statisticsData.profitableOptions],
        ['Con Pérdida', statisticsData.lossOptions],
        ['', ''],
        ['Acción', 'Ganancia Promedio %', 'Total Opciones']
    ];
    
    statisticsData.byAction.forEach(action => {
        data.push([action.accion || action.action, action.averageProfit.toFixed(2), action.count]);
    });
    
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Estadísticas');
    XLSX.writeFile(wb, `estadisticas-${new Date().toISOString().split('T')[0]}.xlsx`);
}

async function exportAccountPDF() {
    const dateFrom = document.getElementById('exportAccountDateFrom').value;
    const dateTo = document.getElementById('exportAccountDateTo').value;
    
    const history = appState.accountHistory || [];
    const withdrawals = appState.withdrawals || [];
    
    let filteredHistory = history;
    let filteredWithdrawals = withdrawals;
    
    if (dateFrom) {
        filteredHistory = filteredHistory.filter(h => new Date(h.date) >= new Date(dateFrom));
        filteredWithdrawals = filteredWithdrawals.filter(w => new Date(w.date) >= new Date(dateFrom));
    }
    if (dateTo) {
        filteredHistory = filteredHistory.filter(h => new Date(h.date) <= new Date(dateTo));
        filteredWithdrawals = filteredWithdrawals.filter(w => new Date(w.date) <= new Date(dateTo));
    }
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text('Historial de Cuenta', 14, 20);
    doc.setFontSize(12);
    doc.text(`Saldo Actual: $${accountBalance.currentAmount.toFixed(2)}`, 14, 30);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}`, 14, 37);
    
    let y = 47;
    doc.setFontSize(14);
    doc.text('Entradas', 14, y);
    y += 10;
    
    doc.setFontSize(10);
    filteredHistory.forEach(entry => {
        if (y > 270) {
            doc.addPage();
            y = 20;
        }
        doc.text(`${formatDate(entry.date)}: +$${entry.amount.toFixed(2)}`, 14, y);
        if (entry.notes) {
            y += 5;
            doc.text(`Notas: ${entry.notes}`, 20, y);
        }
        y += 7;
    });
    
    y += 5;
    doc.setFontSize(14);
    doc.text('Retiros', 14, y);
    y += 10;
    
    doc.setFontSize(10);
    filteredWithdrawals.forEach(withdrawal => {
        if (y > 270) {
            doc.addPage();
            y = 20;
        }
        doc.text(`${formatDate(withdrawal.date)}: -$${withdrawal.amount.toFixed(2)}`, 14, y);
        if (withdrawal.notes) {
            y += 5;
            doc.text(`Notas: ${withdrawal.notes}`, 20, y);
        }
        y += 7;
    });
    
    doc.save(`cuenta-${new Date().toISOString().split('T')[0]}.pdf`);
}

async function exportAccountExcel() {
    const dateFrom = document.getElementById('exportAccountDateFrom').value;
    const dateTo = document.getElementById('exportAccountDateTo').value;
    
    const history = appState.accountHistory || [];
    const withdrawals = appState.withdrawals || [];
    
    let filteredHistory = history;
    let filteredWithdrawals = withdrawals;
    
    if (dateFrom) {
        filteredHistory = filteredHistory.filter(h => new Date(h.date) >= new Date(dateFrom));
        filteredWithdrawals = filteredWithdrawals.filter(w => new Date(w.date) >= new Date(dateFrom));
    }
    if (dateTo) {
        filteredHistory = filteredHistory.filter(h => new Date(h.date) <= new Date(dateTo));
        filteredWithdrawals = filteredWithdrawals.filter(w => new Date(w.date) <= new Date(dateTo));
    }
    
    const data = [
        ['Tipo', 'Fecha', 'Monto', 'Notas']
    ];
    
    filteredHistory.forEach(entry => {
        data.push(['Entrada', entry.date, entry.amount, entry.notes || '']);
    });
    
    filteredWithdrawals.forEach(withdrawal => {
        data.push(['Retiro', withdrawal.date, withdrawal.amount, withdrawal.notes || '']);
    });
    
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Historial');
    XLSX.writeFile(wb, `cuenta-${new Date().toISOString().split('T')[0]}.xlsx`);
}

// ========== CONFIGURACIÓN VISUAL ==========
function setupCustomTheme() {
    const themeSelect = document.getElementById('settingsTheme');
    const customSection = document.getElementById('customThemeSection');
    
    if (themeSelect && customSection) {
        themeSelect.addEventListener('change', async () => {
            if (themeSelect.value === 'custom') {
                customSection.style.display = 'block';
                loadCustomTheme();
            } else {
                customSection.style.display = 'none';
                // Llamar a changeTheme de app.js
                if (typeof changeTheme === 'function') {
                    await changeTheme();
                }
            }
        });
    }
    
    document.getElementById('btnSaveCustomTheme')?.addEventListener('click', saveCustomTheme);
}

function loadCustomTheme() {
    const customTheme = appState.preferences.customTheme;
    if (customTheme) {
        document.getElementById('customPrimaryColor').value = customTheme.primary || '#3498db';
        document.getElementById('customSecondaryColor').value = customTheme.secondary || '#2ecc71';
        document.getElementById('customBgColor').value = customTheme.bg || '#ffffff';
        document.getElementById('customTextColor').value = customTheme.text || '#333333';
        applyCustomTheme(customTheme);
    }
}

function applyCustomTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    root.style.setProperty('--primary-color', theme.primary);
    root.style.setProperty('--secondary-color', theme.secondary);
    root.style.setProperty('--bg-color', theme.bg);
    root.style.setProperty('--text-color', theme.text);
}

// Hacer disponible globalmente
window.applyCustomTheme = applyCustomTheme;

async function saveCustomTheme() {
    const customTheme = {
        primary: document.getElementById('customPrimaryColor').value,
        secondary: document.getElementById('customSecondaryColor').value,
        bg: document.getElementById('customBgColor').value,
        text: document.getElementById('customTextColor').value
    };
    
    applyCustomTheme(customTheme);
    
    appState.preferences.customTheme = customTheme;
    appState.preferences.theme = 'custom';
    
    await apiFetch('/api/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appState.preferences)
    });
    
    // Sincronizar ambos selectores
    const themeSelector = document.getElementById('themeSelector');
    const settingsTheme = document.getElementById('settingsTheme');
    if (themeSelector) themeSelector.value = 'custom';
    if (settingsTheme) settingsTheme.value = 'custom';
    
    alert('Tema personalizado guardado');
}

// Hacer funciones disponibles globalmente
window.updateStatistics = updateStatistics;
window.updateCharts = updateCharts;
window.loadAccountBalance = loadAccountBalance;
window.toggleBalanceLock = toggleBalanceLock;
window.saveBalance = saveBalance;
window.updateCapitalEvolutionChart = updateCapitalEvolutionChart;
window.updateAccountSummary = updateAccountSummary;
window.filterAccountHistory = filterAccountHistory;
window.resetAccountFilter = resetAccountFilter;

// Inicializar eventos avanzados
document.addEventListener('DOMContentLoaded', () => {
    // Estadísticas
    document.getElementById('statChartType')?.addEventListener('change', updateCharts);
    document.getElementById('btnRefreshStats')?.addEventListener('click', updateStatistics);
    
    // Cuenta
    document.getElementById('btnToggleBalanceLock')?.addEventListener('click', toggleBalanceLock);
    document.getElementById('btnSaveBalance')?.addEventListener('click', saveBalance);
    document.getElementById('btnFilterAccountHistory')?.addEventListener('click', filterAccountHistory);
    document.getElementById('btnResetAccountFilter')?.addEventListener('click', resetAccountFilter);
    
    // Exportación
    document.getElementById('btnExportOperationsPDF')?.addEventListener('click', exportOperationsPDF);
    document.getElementById('btnExportOperationsExcel')?.addEventListener('click', exportOperationsExcel);
    document.getElementById('btnExportStatsPDF')?.addEventListener('click', exportStatsPDF);
    document.getElementById('btnExportStatsExcel')?.addEventListener('click', exportStatsExcel);
    document.getElementById('btnExportAccountPDF')?.addEventListener('click', exportAccountPDF);
    document.getElementById('btnExportAccountExcel')?.addEventListener('click', exportAccountExcel);
    
    // Configuración
    setupCustomTheme();
    
    // Cargar saldo y aplicar tema personalizado
    loadAccountBalance();
    if (appState.preferences?.customTheme && appState.preferences.theme === 'custom') {
        applyCustomTheme(appState.preferences.customTheme);
    }
});

