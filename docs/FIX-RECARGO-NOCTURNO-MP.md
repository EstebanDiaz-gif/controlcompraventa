# Corrección: recargo nocturno en el cobro con Mercado Pago

Rama `fix-recargo-nocturno-mp`, sale de `main` (3f1acd3). No está publicada.

## Problema

Con el recargo nocturno activo y "también en el catálogo", el catálogo muestra los precios con recargo, pero el servidor de cobros (`pedido.js`, worker `pekeron-pagos`) recalculaba sin recargo. El cobro online respondía "el total cambió" y terminaba cobrando el precio sin recargo.

## Corrección

- `pedido.js`: si `info.noc.cat` está activo y el recargo corre (horario o prendido a mano), suma el % al precio normal y al mayorista de cada producto, con el redondeo elegido. Usa la misma función que el catálogo (`conRecargo`). Combos, armados y envío no llevan recargo, igual que en el catálogo.
- La hora se toma de Argentina (UTC-3): el servidor corre en UTC y el comprador ve la hora local.
- `almacen-calc.js`: `nocActivo` acepta opcionalmente el minuto del día; sin ese dato funciona como antes.
- `worker/src/index.js`: lee `noc` de `public/info`.
- Sin `cat: true`, nada cambia.

## Pruebas

- `pedido-noc.test.js`: horario, fuera de horario, manual, mayorista con redondeo, combos y envío, igual que el catálogo.
- `worker/index.test.js`: cobro de punta a punta con recargo.
- Suite completa: 127 OK; 2 fallas previas sin relación.

## Para publicar (con tu autorización)

Fusionar en `main`. `pagos.yml` publica el worker solo porque cambian `pedido.js` y `worker/`. No hay reglas ni secretos que tocar.
