// Pekeron para Windows: abre la misma Pekeron de la web y le agrega la impresión directa en la tiketera
// (sin la ventana de impresión). Todo lo demás viene de https://pekeronapp.com y se actualiza solo.
const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
let autoUpdater = null;
try { autoUpdater = require('electron-updater').autoUpdater; } catch (e) { /* sin actualizador (modo desarrollo) */ }

const INICIO = 'https://pekeronapp.com/app.html';
const PROPIO = (u) => { try { const h = new URL(u).hostname; return h === 'pekeronapp.com' || h.endsWith('.pekeronapp.com'); } catch (e) { return false; } };
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function crear() {
  win = new BrowserWindow({
    width: 1280, height: 800, show: false, autoHideMenuBar: true, backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'icono.png'), title: 'Pekeron',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // Lo que no es de Pekeron (WhatsApp, Mercado Pago, mapas) se abre en el navegador de la compu.
  win.webContents.setWindowOpenHandler(({ url }) => { if (PROPIO(url)) return { action: 'allow' }; shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!PROPIO(url)) { e.preventDefault(); shell.openExternal(url); } });
  // F5 recarga y Ctrl+Shift+I abre las herramientas (para revisar algo con un cliente).
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F5') win.webContents.reload();
    if (i.control && i.shift && i.key.toLowerCase() === 'i') win.webContents.toggleDevTools();
  });
  win.webContents.on('did-fail-load', (e, code, desc, url, main) => {
    if (main) win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="font-family:sans-serif;text-align:center;padding:60px"><h2>Sin conexión</h2><p>Pekeron necesita internet. Revisá la conexión.</p><button onclick="location.href=\'' + INICIO + '\'" style="font-size:16px;padding:10px 20px">Reintentar</button></body>'));
  });
  // La web ve "PekeronWin/<versión>" y sabe que está en la app de Windows.
  win.webContents.setUserAgent(win.webContents.getUserAgent() + ' PekeronWin/' + app.getVersion());
  win.loadURL(INICIO);
  actualizar();
}

// Actualización automática: busca la versión nueva en GitHub, la baja en segundo plano y se instala sola
// al cerrar la app. Mientras tanto Pekeron muestra un botón "Reiniciar y actualizar" para hacerlo ya.
let lista = false;
function actualizar() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', (i) => { lista = (i && i.version) || true; if (win) win.webContents.send('actualizacion', lista); });
  autoUpdater.on('error', () => {});
  const buscar = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(buscar, 8000);
  setInterval(buscar, 6 * 60 * 60 * 1000);
}
ipcMain.handle('version', () => ({ version: app.getVersion(), lista }));
ipcMain.handle('reiniciar', () => { if (autoUpdater && lista) setImmediate(() => autoUpdater.quitAndInstall(true, true)); return !!lista; });

// Impresoras instaladas en Windows (para elegir la tiketera en 🧾 Tiketera).
ipcMain.handle('impresoras', async (e) => (await e.sender.getPrintersAsync()).map((p) => ({ nombre: p.name, def: !!p.isDefault })));

// Imprime el ticket (HTML) directo, sin preguntar. ancho y alto en mm; impresora vacía = la predeterminada.
ipcMain.handle('imprimir', async (e, o) => {
  if (!PROPIO(e.senderFrame.url)) return { ok: false, err: 'origen no permitido' };
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(String(o.html || '')));
    const ancho = Math.round((+o.ancho || 58) * 1000), alto = Math.round(Math.max(40, +o.alto || 200) * 1000);
    return await new Promise((res) => {
      w.webContents.print({
        silent: true, printBackground: true, deviceName: o.impresora || '',
        margins: { marginType: 'none' }, pageSize: { width: ancho, height: alto }
      }, (ok, err) => res({ ok, err: ok ? '' : String(err || '') }));
    });
  } finally { setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 1500); }
});

app.whenReady().then(crear);
app.on('window-all-closed', () => app.quit());
