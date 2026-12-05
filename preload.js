// Donne à la page un objet « claude.use('desktop') » identique à celui de l'app Claude.
const { contextBridge, ipcRenderer } = require('electron');
const cbs = {};
ipcRenderer.on('shortcut', (e, acc) => { const f = cbs[acc]; if (f) f(); });
const desktop = {
  install: { state: async () => 'installed', request: async () => 'installed' },
  permissions: { state: async () => 'granted', request: async () => ({}), manage: async () => {} },
  app: { dock: { setIcon: async () => ({ written: true }), setBadge: async () => false } },
  os: { platform: () => ipcRenderer.invoke('os', 'platform'), arch: () => ipcRenderer.invoke('os', 'arch'), tmpdir: () => ipcRenderer.invoke('os', 'tmpdir'), homedir: () => ipcRenderer.invoke('os', 'homedir') },
  fs: {
    mkdir: (p, o) => ipcRenderer.invoke('fs', 'mkdir', p, o),
    writeFile: (p, d, enc) => ipcRenderer.invoke('fs', 'writeFile', p, d, enc),
    readFile: (p, enc) => ipcRenderer.invoke('fs', 'readFile', p, enc),
    copyFile: (a, b) => ipcRenderer.invoke('fs', 'copyFile', a, b),
    exists: p => ipcRenderer.invoke('fs', 'exists', p)
  },
  childProcess: { exec: (cmd, o) => ipcRenderer.invoke('exec', cmd, o) },
  globalShortcut: {
    register: async (acc, cb) => { const ok = await ipcRenderer.invoke('shortcut', 'register', acc); if (ok) cbs[acc] = cb; return ok; },
    unregister: async acc => { delete cbs[acc]; return ipcRenderer.invoke('shortcut', 'unregister', acc); },
    unregisterAll: async () => { for (const k in cbs) delete cbs[k]; return ipcRenderer.invoke('shortcut', 'unregisterAll'); }
  },
  notification: { show: o => ipcRenderer.invoke('notify', o) },
  update: { check: () => ipcRenderer.invoke('upd', 'check'), apply: () => ipcRenderer.invoke('upd', 'apply') },
  window: { show: () => ipcRenderer.invoke('win', 'show'), hide: () => ipcRenderer.invoke('win', 'hide') }
};
contextBridge.exposeInMainWorld('claude', { use: async name => (name === 'desktop' ? desktop : null) });
contextBridge.exposeInMainWorld('__exe', true);
