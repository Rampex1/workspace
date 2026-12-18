// The page's only bridge to the app: terminal sessions, full screen for them, and listening for a tab's name.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  spawn: (project, tool, opts) => ipcRenderer.invoke('pty:spawn', project, tool, opts),
  list: () => ipcRenderer.invoke('pty:list'),
  write: (id, data) => ipcRenderer.send('pty:write', id, data),
  resize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
  kill: (id) => ipcRenderer.send('pty:kill', id),
  bell: (id, on, title) => ipcRenderer.invoke('pty:bell', id, on, title),
  name: (id, name, title) => ipcRenderer.send('pty:name', id, name, title),
  call: (id, on) => ipcRenderer.send('pty:call', id, on),
  full: (on) => ipcRenderer.send('win:full', on),
  onData: (fn) => ipcRenderer.on('pty:data', (_, id, d) => fn(id, d)),
  onExit: (fn) => ipcRenderer.on('pty:exit', (_, id) => fn(id)),
  onState: (fn) => ipcRenderer.on('pty:state', (_, id, state) => fn(id, state)),
  onGoto: (fn) => ipcRenderer.on('pty:goto', (_, id) => fn(id)),
  seen: (id) => ipcRenderer.send('pty:seen', id),
  listen: (on) => ipcRenderer.send('voice:listen', on),
  onHeard: (fn) => ipcRenderer.on('voice:heard', (_, text) => fn(text)),
  onVoiceError: (fn) => ipcRenderer.on('voice:error', (_, why) => fn(why)),
});
