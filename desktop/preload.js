// The page's only bridge to the app: terminal sessions, nothing else.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  spawn: (project, tool, opts) => ipcRenderer.invoke('pty:spawn', project, tool, opts),
  list: () => ipcRenderer.invoke('pty:list'),
  write: (id, data) => ipcRenderer.send('pty:write', id, data),
  resize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
  kill: (id) => ipcRenderer.send('pty:kill', id),
  onData: (fn) => ipcRenderer.on('pty:data', (_, id, d) => fn(id, d)),
  onExit: (fn) => ipcRenderer.on('pty:exit', (_, id) => fn(id)),
});
