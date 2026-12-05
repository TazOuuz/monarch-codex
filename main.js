// Monarch Codex : programme Windows (Electron).
// L'appli elle-même est dans app/ (le même index.html que la version Claude).
// Ce fichier lui donne ce que l'app Claude lui fournissait : fichiers, capture (PowerShell), raccourci global, notifications.
// Elle ne lit que l'image de l'écran : aucun accès au jeu.
const { app, BrowserWindow, ipcMain, globalShortcut, Notification, shell, protocol, net, nativeImage, dialog } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const os = require('os');
const { exec } = require('child_process');
const { pathToFileURL } = require('url');

// Adresse en ligne de l'appli (ex. une page GitHub) : si elle répond, les joueurs ont toujours la dernière version
// sans réinstaller. Vide = on utilise la copie intégrée au programme.
const REMOTE = '';

// Garde le même dossier de données qu'avant le changement de nom (réglages, corrections, timers).
app.setPath('userData', path.join(app.getPath('appData'), 'Monarch Codex'));

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const APP_DIR = path.join(__dirname, 'app');
const home = p => (p.startsWith('~/') || p.startsWith('~\\')) ? path.join(os.homedir(), p.slice(2)) : (path.isAbsolute(p) ? p : path.join(os.homedir(), p));
let win;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

async function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 900, minWidth: 720, minHeight: 600,
    backgroundColor: '#0b0716', title: 'Monarch',
    icon: nativeImage.createFromPath(path.join(APP_DIR, 'icon256.png')),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false }
  });
  // liens externes (Discord…) dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://') && !(REMOTE && url.startsWith(REMOTE))) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  let url = 'app://local/index.html';
  if (REMOTE) { try { const r = await net.fetch(REMOTE + 'version.json', { cache: 'no-store' }); if (r.ok) url = REMOTE + 'index.html'; } catch (e) {} }
  await win.loadURL(url);
  setTimeout(checkUpdate, 4000);
}

// ---- nouvelle version publiée sur GitHub ? (une vérification par lancement) ----
const RELEASES = 'https://api.github.com/repos/TazOuuz/monarch-codex/releases/latest';
const newer = (a, b) => { const p = s => String(s).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate() {
  try {
    const r = await net.fetch(RELEASES, { headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'Monarch' } });
    if (!r.ok) return;
    const rel = await r.json();
    if (!rel || !rel.tag_name || !newer(rel.tag_name, app.getVersion())) return;
    const exe = (rel.assets || []).find(a => /\.exe$/i.test(a.name));
    const { response } = await dialog.showMessageBox(win, {
      type: 'info', title: 'Monarch', buttons: ['Télécharger', 'Plus tard'], defaultId: 0, cancelId: 1,
      message: 'Nouvelle version disponible : ' + rel.tag_name,
      detail: 'Tu as la version ' + app.getVersion() + '. Télécharge la nouvelle, lance-la, puis supprime l\'ancien fichier .exe.\nTes réglages et tes corrections sont gardés.'
    });
    if (response === 0) shell.openExternal(exe ? exe.browser_download_url : rel.html_url);
  } catch (e) {}
}

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());

// ---- pont vers la page (mêmes noms que l'API « desktop » de Claude) ----
ipcMain.handle('fs', async (e, op, a, b, c) => {
  switch (op) {
    case 'mkdir': return fsp.mkdir(home(a), b || {});
    case 'writeFile': return fsp.writeFile(home(a), typeof b === 'string' ? b : Buffer.from(b), c || undefined);
    case 'readFile': { const d = await fsp.readFile(home(a), b || undefined); return typeof d === 'string' ? d : new Uint8Array(d); }
    case 'copyFile': return fsp.copyFile(home(a), home(b));
    case 'exists': return fsp.access(home(a)).then(() => true, () => false);
    default: throw new Error('EINVAL: ' + op);
  }
});
ipcMain.handle('exec', (e, cmd, o = {}) => new Promise(res => {
  exec(cmd, { timeout: o.timeout || 30000, cwd: o.cwd ? home(o.cwd) : undefined, windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
    res({ stdout: String(stdout || ''), stderr: String(stderr || ''), code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, signal: err && err.signal || null, truncated: false });
  });
}));
ipcMain.handle('os', (e, k) => ({ platform: process.platform, arch: process.arch, tmpdir: os.tmpdir(), homedir: os.homedir() })[k]);
ipcMain.handle('shortcut', (e, op, acc) => {
  if (op === 'register') { try { return globalShortcut.register(acc, () => win && win.webContents.send('shortcut', acc)); } catch (err) { return false; } }
  if (op === 'unregister') return globalShortcut.unregister(acc);
  if (op === 'unregisterAll') return globalShortcut.unregisterAll();
});
ipcMain.handle('notify', (e, o) => { if (Notification.isSupported()) new Notification({ title: (o && o.title) || 'Monarch', body: (o && o.body) || '' }).show(); });
ipcMain.handle('win', (e, op) => {
  if (!win) return;
  if (op === 'show') { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  if (op === 'hide') win.minimize();
});
