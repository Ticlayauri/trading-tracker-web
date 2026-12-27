# Trading Options Tracker

Aplicación web para registrar y analizar operaciones de trading con opciones (CALL/PUT): compras, ventas, estrategias, acciones, estadísticas y evolución de capital.

Funciona en **dos modos**:

- **Modo local**: servidor Node.js/Express que guarda datos en archivos JSON (`data/`). Se usa con `npm start` en `http://localhost:8080`.
- **Modo nube**: la misma app servida como sitio estático (GitHub Pages, Netlify, etc.). Los datos se guardan en **Google Sheets** y las imágenes en **Google Drive**, usando la cuenta de Google del usuario (OAuth). No requiere servidor.

La capa `public/js/api.js` detecta el modo automáticamente: si detecta el backend local lo usa; si no, trabaja contra Google. Se puede forzar con `?cloud=1` o `?local=1` en la URL.

---

## Estructura del proyecto

```
tracker-corregido/
├── server.js              # Backend Express (solo modo local)
├── package.json           # Dependencias del modo local
├── data/                  # JSONs + images/ (modo local, NO subir a git)
└── public/                # App web estática (lo que se publica en la nube)
    ├── index.html         # Estructura de la app: paneles, formularios, modales
    ├── css/style.css      # Estilos, lightbox de imágenes, overlay de login
    └── js/
        ├── api.js         # CAPA DE DATOS: modo local/nube, auth Google, Sheets/Drive
        ├── app.js         # Lógica principal de la UI (~4200 líneas)
        ├── advanced.js    # Estadísticas, gráficos Chart.js, exportar PDF/Excel
        └── config.js      # GOOGLE_CLIENT_ID (único valor a configurar)
```

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | HTML5, CSS3, JavaScript vanilla (sin frameworks) |
| Gráficos | Chart.js (CDN) |
| Exportación | jsPDF + SheetJS/xlsx (CDN) |
| Backend local | Node.js + Express + Multer (solo modo local) |
| Datos en nube | Google Sheets API + Google Drive API |
| Auth en nube | Google Identity Services (OAuth 2.0, token client) |
| Almacenamiento config | Drive `appDataFolder` (sincroniza Sheet/ carpeta entre dispositivos de la misma cuenta) |
| Hosting web | Cualquier hosting estático (GitHub Pages, Netlify, Cloudflare Pages) |
| Almacenamiento local | Archivos JSON en `data/` |

## Modelo de datos

Cada operación (`operations`) contiene:

- `accion`, `tipoOpcion` (CALL/PUT), `precioCompra`, `fechaCompra`, `horaCompra`
- `estrategia` `{nombre, autor}`, `comentario`, `colorMarca`, `bloqueada`, `estado`
- `opciones[]`: cada opción tiene `sellPrice`, `sellDate`, `sellTime`, `status` (Comprada/Vendida), `profitPercentage` (calculado en servidor/capa API)
- `images[]`: en modo local son filenames en `data/images/`; en nube son fileIds de Drive

Otras entidades: `actions` (strings), `strategies`, `accountHistory`, `withdrawals`, `preferences`, `accountBalance`.

En Google Sheets cada entidad es una pestaña (`Operations`, `Actions`, etc.) con formato de 2 columnas: `id | JSON`.

## Reglas de negocio (implementadas en `server.js` y replicadas en `api.js`)

- Estado de operación: `CERRADA` si todas las opciones están `Vendida`, si no `ABIERTA`.
- Color automático: verde si ganancia promedio > 0, rojo si < 0, celeste si no hay ventas.
- `profitPercentage = (sellPrice - precioCompra) / precioCompra * 100` (se acepta sellPrice = 0).
- Operación `bloqueada` no permite edición/borrado (excepto cambiar el bloqueo).
- Historial de cuenta suma al saldo; retiros restan; editar/borrar revierte el ajuste.
- Saldo bloqueado rechaza cambios de `currentAmount`.

## Configuración para el modo nube (Google Cloud)

1. Crear proyecto en https://console.cloud.google.com
2. Habilitar **Google Sheets API** y **Google Drive API**
3. Pantalla de consentimiento OAuth → External → agregar usuarios de prueba
4. Credenciales → ID de cliente OAuth → Aplicación web
5. Orígenes autorizados de JavaScript: URL del hosting + `http://localhost:8080`
6. Copiar el Client ID en `public/js/config.js`

La app crea automáticamente el spreadsheet **"Trading Tracker"** y la carpeta **"TradingTracker-Images"** en el Drive del usuario, y guarda sus IDs en `appDataFolder` (sincronización entre dispositivos con la misma cuenta).

## Uso

### Modo local

```bash
npm install
npm start
# http://localhost:8080
```

### Modo nube

Subir el **contenido** de `public/` a la raíz del hosting estático (GitHub Pages: rama `main` / root, o carpeta `/docs`).

## Migración local → nube

Con el servidor local corriendo (`npm start`), abrir la web en modo nube → ⚙️ Configuración → Datos → **"Importar datos desde copia local"**. Sube operaciones, historial, saldo y las imágenes a Drive.

## Notas

- Las imágenes en Drive se comparten como "cualquier persona con el enlace" para poder mostrarlas en `<img>` (los IDs de Drive no son adivinables).
- El token de Google dura ~1 hora; la app pide login de nuevo al expirar.
- `data/` y `node_modules/` están en `.gitignore` (datos personales, no subir).

## Cambios de diciembre 2026

- Menos llamadas a Google: datos en memoria (se descartan al volver a la pestaña) y una sola escritura por pestaña, sin borrado previo.
- Aviso "Guardando…", mensajes de error y corrección del bloqueo al crear/editar.
- Botón **Vender** (venta parcial) y código de compra `AAAAMMDD-ACCION-TIPO-XXX`.
- Fotos nuevas nombradas `CODIGO_n.ext` (en modo local el servidor las renombra); en la nube, las quitadas van a la papelera de Drive.
- Campos nuevos: strike, vencimiento, comisión (total de la compra), precio de la acción y motivo de salida. Hora obligatoria.
- **Exportar CSV**: una fila por venta, más una por las opciones pendientes. No sumar `comision` por fila: se repite en cada compra.
- Código nuevo en `public/js/mejoras.js` (se carga al final).

Segunda entrega: lectura con `batchGet`, compra y opciones (y ventas múltiples) en una sola escritura, escritura solo de filas cambiadas (reduce, no elimina, choques entre dispositivos), fotos reducidas y subidas en paralelo, miniaturas, botón para renombrar fotos antiguas, papelera al eliminar compras y estilos según el tema (`css/style.css`).

Tercera entrega: motivos de venta personalizados (guardados en `preferences.motivos`, con ✕ y edición desde la compra), gráfico de capital con altura fija y colores del tema, y exportaciones: la vista agrupada/desagrupada y el tipo de gráfico (PDF de estadísticas) ya funcionan; Excel/PDF de operaciones incluyen las ventas.
