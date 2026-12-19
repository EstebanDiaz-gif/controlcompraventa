// Lo único que la web de Pekeron ve de la app: imprimir directo, la lista de impresoras y la actualización.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pekeronNativo', {
  tipo: 'windows',
  impresoras: () => ipcRenderer.invoke('impresoras'),
  imprimirHtml: (o) => ipcRenderer.invoke('imprimir', { html: o.html, ancho: o.ancho, alto: o.alto, impresora: o.impresora }),
  // Actualización: versión instalada, aviso cuando la nueva ya está bajada, y reiniciar para instalarla.
  version: () => ipcRenderer.invoke('version'),
  alActualizar: (cb) => { ipcRenderer.on('actualizacion', (e, v) => cb(v)); },
  reiniciar: () => ipcRenderer.invoke('reiniciar')
});
