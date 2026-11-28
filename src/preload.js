const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petApi', {
  setIgnoreMouse: (ignore) => ipcRenderer.invoke('win:set-ignore-mouse', ignore),
  getWindowPos: () => ipcRenderer.invoke('win:get-position'),
  setWindowPos: (x, y) => ipcRenderer.send('win:set-position', { x, y }),
  dragEnd: () => ipcRenderer.invoke('win:drag-end'),
  getCursorRel: () => ipcRenderer.invoke('win:get-cursor-rel'),

  getState: () => ipcRenderer.invoke('pet:get-state'),
  updateConfig: (patch) => ipcRenderer.invoke('pet:update-config', patch),
  markRead: () => ipcRenderer.invoke('pet:mark-read'),
  clearNotifications: () => ipcRenderer.invoke('pet:clear-notifications'),
  showContextMenu: () => ipcRenderer.invoke('pet:show-context-menu'),

  getAgStatus: () => ipcRenderer.invoke('ag:status'),
  listConversations: () => ipcRenderer.invoke('ag:list-conversations'),
  createConversation: (text, model) => ipcRenderer.invoke('ag:create-conversation', { text, model }),

  startVoice: () => ipcRenderer.invoke('voice:start'),
  stopVoice: () => ipcRenderer.invoke('voice:stop'),

  onEvent: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('pet:event', handler);
    return () => ipcRenderer.removeListener('pet:event', handler);
  },
});
