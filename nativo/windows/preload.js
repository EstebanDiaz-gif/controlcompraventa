// Lo único que la web de Pekeron ve de la app: imprimir directo y la lista de impresoras.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pekeronNativo', {
  tipo: 'windows',
  impresoras: () => ipcRenderer.invoke('impresoras'),
  imprimirHtml: (o) => ipcRenderer.invoke('imprimir', { html: o.html, ancho: o.ancho, alto: o.alto, impresora: o.impresora })
});
