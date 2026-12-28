// Dirección del servidor de pagos (Cloudflare Worker, carpeta worker/). Vacío = el pago online con Mercado Pago no aparece.
// Fase 4.4: en el entorno de pruebas aislado no hay servidor de pagos (el real usa el Firebase real): vacío.
import { entornoPruebas } from './firebase-config.js';
export const PAGOS_URL = entornoPruebas ? '' : 'https://pekeron-pagos.jediaz159.workers.dev';
