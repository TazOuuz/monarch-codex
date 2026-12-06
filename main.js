// Monarch : programme Windows (Electron).
// L'appli elle-même est dans app/ (le même index.html que la version Claude).
// Ce fichier lui donne ce que l'app Claude lui fournissait : fichiers, capture (PowerShell), raccourci global, notifications.
// Elle ne lit que l'image de l'écran : aucun accès au jeu.
const { app, BrowserWindow, ipcMain, globalShortcut, Notification, shell, protocol, net, nativeImage, dialog, screen } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const os = require('os');
const { exec } = require('child_process');
const { pathToFileURL } = require('url');

// Mises à jour sans réinstaller : la page (app/) est retéléchargée depuis GitHub quand une version plus récente
// est publiée, et rangée dans le dossier de données. Le .exe n'est à remplacer que si version.json le demande (champ "exe").
const REMOTE = '';
const RAW = 'https://raw.githubusercontent.com/TazOuuz/monarch-codex/main/app/';

// Garde le même dossier de données qu'avant le changement de nom (réglages, corrections, timers).
app.setPath('userData', path.join(app.getPath('appData'), 'Monarch Codex'));

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const APP_DIR = path.join(__dirname, 'app');
const UPD_DIR = path.join(app.getPath('userData'), 'app-maj');
const pv = s => String(s || '0').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
const vgt = (a, b) => { const x = pv(a), y = pv(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
const readV = async dir => { try { return JSON.parse(await fsp.readFile(path.join(dir, 'version.json'), 'utf8')); } catch (e) { return null; } };
let useUpd = false;
async function localVersion() {
  const b = await readV(APP_DIR), u = await readV(UPD_DIR);
  useUpd = !!(u && b && vgt(u.v, b.v));
  return useUpd ? u : b;
}
async function remoteVersion() {
  const r = await net.fetch(RAW + 'version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
// télécharge la nouvelle page dans un dossier temporaire, puis remplace l'ancienne d'un coup
async function applyUpdate(rv) {
  const files = Array.isArray(rv.files) && rv.files.length ? rv.files : ['index.html', 'icons.json', 'thumbs.json'];
  const tmp = UPD_DIR + '.tmp';
  await fsp.rm(tmp, { recursive: true, force: true });
  for (const f of files) {
    if (f.includes('..') || path.isAbsolute(f)) continue;
    const r = await net.fetch(RAW + f + '?v=' + encodeURIComponent(rv.v), { cache: 'no-store' });
    if (!r.ok) throw new Error(f + ' : HTTP ' + r.status);
    const out = path.join(tmp, f);
    await fsp.mkdir(path.dirname(out), { recursive: true });
    await fsp.writeFile(out, Buffer.from(await r.arrayBuffer()));
  }
  await fsp.writeFile(path.join(tmp, 'version.json'), JSON.stringify(rv));
  await fsp.rm(UPD_DIR, { recursive: true, force: true });
  await fsp.rename(tmp, UPD_DIR);
  useUpd = true;
}
const exeTooOld = rv => !!(rv && rv.exe && vgt(rv.exe, app.getVersion()));
const home = p => (p.startsWith('~/') || p.startsWith('~\\')) ? path.join(os.homedir(), p.slice(2)) : (path.isAbsolute(p) ? p : path.join(os.homedir(), p));
let win;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

async function createWindow() {
  // taille de fenêtre : agrandie au premier lancement, puis comme l'utilisateur l'a laissée
  const WS_FILE = path.join(app.getPath('userData'), 'fenetre.json');
  let ws = { max: true };
  try { ws = Object.assign(ws, JSON.parse(await fsp.readFile(WS_FILE, 'utf8'))); } catch (e) {}
  const b = ws.bounds && screen.getAllDisplays().some(d => { const a = d.workArea; return ws.bounds.x < a.x + a.width && ws.bounds.x + ws.bounds.width > a.x && ws.bounds.y < a.y + a.height && ws.bounds.y + ws.bounds.height > a.y; }) ? ws.bounds : null;
  win = new BrowserWindow({
    ...(b || { width: 1280, height: 900 }), show: false, minWidth: 720, minHeight: 600,
    backgroundColor: '#0b0716', title: 'Monarch',
    icon: nativeImage.createFromPath(path.join(APP_DIR, 'icon256.png')),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false }
  });
  win.show();
  if (ws.max) { win.maximize(); setTimeout(() => { try { if (!win.isMaximized()) win.maximize(); } catch (e) {} }, 300); }
  const saveWs = () => { try { require('fs').writeFileSync(WS_FILE, JSON.stringify({ max: win.isMaximized(), bounds: win.isMaximized() || win.isMinimized() ? ws.bounds : win.getBounds() })); } catch (e) {} };
  win.on('resize', () => { if (!win.isMaximized() && !win.isMinimized()) ws.bounds = win.getBounds(); });
  win.on('move', () => { if (!win.isMaximized() && !win.isMinimized()) ws.bounds = win.getBounds(); });
  win.on('close', saveWs);
  // liens externes (Discord…) dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://') && !(REMOTE && url.startsWith(REMOTE))) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  // au lancement : si une version plus récente est publiée, on la récupère avant d'ouvrir (4 s max, sinon plus tard)
  const lv = await localVersion();
  try {
    const rv = await Promise.race([remoteVersion(), new Promise((_, no) => setTimeout(() => no(new Error('lent')), 4000))]);
    if (rv && rv.v && lv && vgt(rv.v, lv.v) && !exeTooOld(rv)) await Promise.race([applyUpdate(rv), new Promise((_, no) => setTimeout(() => no(new Error('lent')), 20000))]);
  } catch (e) {}
  let url = 'app://local/index.html';
  if (REMOTE) { try { const r = await net.fetch(REMOTE + 'version.json', { cache: 'no-store' }); if (r.ok) url = REMOTE + 'index.html'; } catch (e) {} }
  await win.loadURL(url);
  setTimeout(checkUpdate, 4000);
}

// ---- nouveau .exe nécessaire ? (seulement si version.json le demande avec "exe") ----
async function checkUpdate() {
  try {
    const rv = await remoteVersion();
    if (!exeTooOld(rv)) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'info', title: 'Monarch', buttons: ['Télécharger', 'Plus tard'], defaultId: 0, cancelId: 1,
      message: 'Nouvelle version du programme : ' + rv.v,
      detail: 'Cette mise à jour demande de remplacer le fichier .exe (tu as la version ' + app.getVersion() + '). Télécharge la nouvelle, lance-la, puis supprime l\'ancien fichier.\nTes réglages, tes timers et tes corrections sont gardés.'
    });
    if (response === 0) shell.openExternal('https://github.com/TazOuuz/monarch-codex/releases/latest');
  } catch (e) {}
}
ipcMain.handle('upd', async (e, op) => {
  const lv = await localVersion();
  if (op === 'check') {
    const rv = await remoteVersion();
    return { local: lv && lv.v, remote: rv.v, notes: rv.notes || [], exe: app.getVersion(), needExe: exeTooOld(rv), newer: !!(lv && vgt(rv.v, lv.v)) };
  }
  if (op === 'apply') {
    const rv = await remoteVersion();
    if (exeTooOld(rv)) return { ok: false, needExe: true, remote: rv.v };
    if (lv && !vgt(rv.v, lv.v)) return { ok: true, same: true, remote: rv.v };
    await applyUpdate(rv);
    return { ok: true, remote: rv.v };
  }
});

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR)) return new Response('', { status: 403 });
    if (useUpd) {
      const uf = path.normalize(path.join(UPD_DIR, rel));
      if (uf.startsWith(UPD_DIR)) return fsp.access(uf).then(() => net.fetch(pathToFileURL(uf).toString()), () => net.fetch(pathToFileURL(file).toString()));
    }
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
