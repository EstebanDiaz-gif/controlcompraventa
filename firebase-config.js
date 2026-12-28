// Proyecto de Firebase de Pekeron Gestión.
// Fase 4.4: entorno de PRUEBAS aislado. En https://pekeron-gestion-pruebas.pages.dev (y sus vistas previas) la app usa
// un proyecto de Firebase de PRUEBA, nunca el real. Mientras FIREBASE_PRUEBAS sea null, ese sitio muestra
// "Falta configurar Firebase" y no se conecta a nada. Los demás dominios (pekeronapp.com, pekeron-pruebas.pages.dev)
// siguen exactamente igual que antes, con el proyecto real.
const REAL = {
  apiKey: "AIzaSyDvPJSTst4xGQtzIegLkpftpi7sN6r78b4",
  authDomain: "controlcompraventa.firebaseapp.com",
  projectId: "controlcompraventa",
  storageBucket: "controlcompraventa.firebasestorage.app",
  messagingSenderId: "1057013070239",
  appId: "1:1057013070239:web:f60331665e3bbf609be5aa"
};
// Pegar acá la configuración web del proyecto de PRUEBA (Firebase → Configuración del proyecto → Tus apps).
const FIREBASE_PRUEBAS = null;

const host = typeof location !== 'undefined' ? location.hostname : '';
export const entornoPruebas = host === 'pekeron-gestion-pruebas.pages.dev' || host.endsWith('.pekeron-gestion-pruebas.pages.dev');
const pruebaOk = !!(FIREBASE_PRUEBAS && FIREBASE_PRUEBAS.projectId && FIREBASE_PRUEBAS.projectId !== REAL.projectId && FIREBASE_PRUEBAS.apiKey !== REAL.apiKey);
export const firebaseConfig = entornoPruebas ? (pruebaOk ? FIREBASE_PRUEBAS : { apiKey: 'PEGAR-configuracion-del-proyecto-de-prueba', projectId: 'sin-configurar' }) : REAL;
