# Fase 4.1 · Catálogo público resumido

Estado al 27/12/2026: implementada y validada en ramas de desarrollo. Nada está en `main`, en producción ni en las reglas publicadas.

- Gestión: rama `fase-4-1-catalogo`, actualizada con `main` hasta `3f1acd3` (recargo nocturno, buscador de fiado, web). El diff contra `main` contiene solo archivos de esta fase.
- Marketplace: rama `ronda-development`, commit `2619926` (sin cambios en esta revisión).

## Qué cambia

El catálogo web, el cobro con Mercado Pago y el marketplace dejan de leer la colección `stock/` (una lectura por talle, con cantidades exactas y, a veces, con el costo). Leen un resumen que publica la propia app:

| Documento | Contenido |
| --- | --- |
| `stores/{sid}/public/cat` | Cabecera: cantidad de bloques, hash de cada bloque, cantidad de productos, `q` (muestra cantidades), `on` (catálogo encendido), `ih` (huella de `public/info`) |
| `stores/{sid}/public/cat_d{i}` | Productos: clave, id de una ficha, nombre, código, categoría, precios, mínimo mayorista, descripción, destacado, talles con stock, `u` (últimas unidades), `nf` (solo catálogo propio), `dm` (ejemplo) |
| `stores/{sid}/public/cat_i{i}` | Miniaturas de las fotos |

Nunca lleva costo, proveedor, movimientos, ventas, clientes, caja, empleados ni el id de traspaso. La cantidad exacta solo va si la tienda activa "Mostrar cuántas unidades quedan".

Los almacenes no cambian: ya publicaban su lista resumida (`public/lista_*`).

### Archivos

| Repo | Archivo | Cambio |
| --- | --- | --- |
| Gestión | `catpub.js` (nuevo) | Arma el resumen, lo divide en bloques por tamaño real y publica solo lo que cambió |
| Gestión | `app.html` | Publicador conectado al listener del stock y de `public/info`; opciones "Mostrar solo en mi catálogo" (producto) y "Mostrar cuántas unidades quedan" (tienda) |
| Gestión | `catalogo.html` | Usa el resumen si existe (nunca el stock en ese caso); sin resumen, como antes |
| Gestión | `pedido.js`, `worker/src/index.js` | Cobro con Mercado Pago sobre el resumen; `LEER_STOCK_PUBLICO=0` apaga la lectura del stock |
| Gestión | `firestore.rules` | Paso A: el equipo escribe `public/cat*` con campos fijos (el stock sigue público hasta el paso B) |
| Gestión | `verificar-resumen.html` (nuevo) | Revisión de solo lectura para el propietario |
| Gestión | `pruebas-reglas/`, `.github/workflows/reglas.yml` (nuevos) | Reglas en el emulador oficial de Firestore |
| Gestión | `sw.js` | `ventas-v289` y `catpub.js` en la copia offline |
| Marketplace | `functions/api/gestion.js`, `js/vistas/producto.js` | Lee solo el resumen (caché por hash); "Quedan pocas unidades" |

## Sincronización

Todo cambio de stock sale de la app de un integrante del equipo, y todas las sesiones escuchan la colección completa del stock.

- **Quién publica:** el dispositivo que hizo el cambio. Lo reconoce porque la actualización del listener trae escrituras propias pendientes (`hasPendingWrites`), y publica a los 5 segundos.
- **Los demás dispositivos** reciben el mismo cambio, pero solo revisan entre 60 y 120 segundos después, por si el primero no llegó a publicar (se cerró o se quedó sin batería). Leen la cabecera y, si ya está al día, no escriben. Así las escrituras no se multiplican por la cantidad de dispositivos abiertos (en la versión anterior se multiplicaban: corregido en esta revisión).
- **Sin conexión:** la venta se guarda en el celular, el resumen no se toca y, al volver la conexión, ese dispositivo publica con lo que tiene.
- **Al cerrar o minimizar** la app se publica lo pendiente.
- **Solo se escribe** lo que cambió: el bloque del producto afectado y la cabecera. Con cantidades ocultas, una venta que no agota un talle ni cruza a "últimas unidades" no escribe nada.
- **Concurrencia:** si dos dispositivos publican a la vez, gana el último. La revisión de los demás dispositivos vuelve a dejarlo exacto.

Escritores del stock revisados en el código (y verificados por `catpub.cableado.test.js`): `app.html` (ventas, compras, devoluciones, ajustes, edición, borrado, importación, destacados, fotos), `traspasos.js` (despacho, recepción, cancelación), `almacen.js` y `demo.js`. Todos escriben sobre la tienda abierta, que es la que escucha el listener. Ninguna otra página escribe el stock.

## Pruebas

| Prueba | Dónde | Resultado |
| --- | --- | --- |
| Reglas paso A (las de esta rama) | Emulador oficial de Firestore en GitHub Actions, proyecto `demo-pekeron-reglas` ([corrida #4](https://github.com/EstebanDiaz-gif/controlcompraventa/actions/runs/52114038553)) | 11/11 |
| Reglas paso B (stock cerrado) | Ídem | 11/11 |
| Unitarias del resumen y del cobro | Local y GitHub Actions | 17/17 |
| Simulación con varios dispositivos (`catpub.sim.test.js`) | Local, 3 corridas | 7/7 en cada corrida |
| Cableado de escritores (`catpub.cableado.test.js`) | Local | 3/3 |
| Suite completa de Gestión | Local | 138 OK; 2 fallas previas sin relación (`access.test.js`, `handlers.test.js` buscan `../lib/`, que no existe) |
| Catálogo web en Chrome (`pruebas-e2e/catalogo_resumen.py`) | Local, Firebase simulado | 16/16 |
| Página de verificación | Local, Firebase simulado | 3/3 |
| Marketplace | Local | 30/30 |

Las pruebas de reglas no usan datos simulados: corren las reglas reales en el emulador oficial. En este entorno de trabajo no se pudo bajar el emulador (descarga bloqueada), por eso corren en GitHub Actions. El workflow solo se ejecuta en ramas `fase-*` y no publica nada.

Qué cubren:
- **Paso A:**
  - Cualquiera lee el resumen.
  - Un empleado y un administrador publican cabecera y bloques válidos.
  - Se rechazan campos extra (por ejemplo, costo), tipos o tamaños incoherentes y nombres de documento que no son del resumen.
  - El empleado borra bloques sobrantes pero no la cabecera.
  - Nadie sin cuenta ni de otra tienda publica.
  - `costos/` nunca es público.
  - El stock de almacenes y de catálogos apagados nunca es público.
  - El stock de una tienda con catálogo sigue público (compatibilidad).
- **Paso B:** lo mismo, y además el stock deja de ser público aunque el catálogo esté activado.

Simulación (cada caso verifica que el resumen publicado sea exactamente el del stock de la nube, sin costos):
- Venta que no agota.
- Venta que agota un talle.
- Devolución.
- Compra de producto nuevo y compra que suma stock.
- Cambio de precio en todos los talles.
- Ocultar un producto y marcarlo "solo en mi catálogo".
- Ajuste a cero.
- Eliminar un producto.
- Importación de 40 productos.
- Traspaso que sale y traspaso que entra.
- Paso a "últimas unidades".
- Dispositivo sin conexión con cambios cruzados.
- Cierre de la app antes de publicar.
- Ráfaga de 30 operaciones simultáneas desde 3 dispositivos.
- Catálogo apagado.
- Cantidades visibles.

Compatibilidad:
- Los catálogos existentes funcionan sin resumen (leen el stock como hoy) y con resumen, también con el stock cerrado.
- El recargo nocturno de `main` se aplica sobre los precios del resumen (verificado: 32.000 + 10 % = 35.200).
- El cobro con Mercado Pago da el mismo total con el resumen que con el stock.

### Pendiente (solo con Firebase real, en `pruebas`)

- Recorrido completo con la app real.
- Venta sin conexión en un celular.
- Cobro real con Mercado Pago.

## Revisión de datos expuestos

- El resumen tiene lista cerrada de campos (`armar()` en `catpub.js`). Las pruebas verifican que no aparezcan costos.
- Las reglas impiden campos extra en la cabecera y en los bloques, pero no revisan el contenido de cada producto dentro de la lista. Un integrante del equipo podría publicar a propósito datos falsos o internos. Es el mismo nivel de confianza que ya tiene para cargar el stock.
- Mientras no se aplique el paso B, el stock de las tiendas con catálogo sigue público en producción, con cantidades y, en casos puntuales, con costo:
  - una compra, importación o traspaso cargado antes de que la app termine de leer `costos/`;
  - un traspaso, cuya regla deja al empleado escribir `c` en el stock.
- En tu tienda no hay fichas con costo (revisado el 23/12). Las demás tiendas se revisan con `verificar-resumen.html`.

### Observación fuera de la fase 4.1

El recargo nocturno nuevo (`main`) se muestra en el catálogo si la tienda activa "también en el catálogo", pero el servidor de cobros con Mercado Pago (`pedido.js`) recalcula el total sin recargo. Con el recargo activo, el cobro online devuelve "el total cambió" y cobra el precio sin recargo. Ya pasa en `main`; no lo cambié.

## Consumo estimado (plan gratis Spark)

Límites diarios compartidos por todos los clientes de Gestión: 50.000 lecturas, 20.000 escrituras, 20.000 borrados.

| Concepto | Antes | Con la fase 4.1 |
| --- | --- | --- |
| Visita a un catálogo de 300 modelos | 900 lecturas | 34 |
| Publicar un cambio visible | — | 1 lectura + 2 escrituras, sin importar cuántos dispositivos estén abiertos |
| Revisión de los otros dispositivos | — | 1 lectura cada uno por tanda de cambios (60-120 s), sin escrituras |
| 50 tiendas con 30 cambios visibles por día | — | ~1.500-4.500 lecturas + 3.000 escrituras (15 %) |
| Marketplace, 30 tiendas, refresco cada 15 min, con KV | — | ~6.000 lecturas por día (12 %) |
| Marketplace, 30 tiendas, sin KV, 2 ubicaciones | — | ~12.000 (24 %) |

## Migración

Cada paso necesita tu aprobación. Ninguno se ejecutó.

1. **Probar en `pruebas`.**
   - Pasar `fase-4-1-catalogo` a `pruebas` y conectarla en Cloudflare (pendiente según `CLAUDE.md`).
   - Hacer el recorrido de "Pendiente".
2. **Publicar la app en `main`.**
   - Al abrir la app, el administrador de cada tienda con catálogo publica el resumen (las reglas actuales ya le permiten escribir `public/*`). Los empleados todavía no pueden.
   - El catálogo usa el resumen donde existe y el stock donde no.
   - Se publican automáticamente: GitHub Pages (app y catálogo) y el worker de pagos (`pagos.yml`, porque cambian `pedido.js` y `worker/`).
3. **Publicar las reglas del paso A** (`firestore.rules` de la rama) en Firebase de Gestión.
   - Antes, que el workflow de reglas esté en verde.
   - Desde ahí también publican los empleados.
4. **Verificar.**
   - Abrir `pekeronapp.com/verificar-resumen.html` con la cuenta de propietario.
   - Todas las tiendas tienen que estar en "Al día" y ninguna ficha pública con costo.
   - Esperar al menos una semana para que todas abran la app.
5. **Paso B: cerrar el stock.**
   - En el worker de pagos (`pekeron-pagos`), agregar `LEER_STOCK_PUBLICO = "0"` en `[vars]` de `worker/wrangler.toml.tpl`. Se publica solo con `pagos.yml`: no hay que cargarla en el panel de Cloudflare, porque cada publicación la pisaría.
   - Generar las reglas con `pruebas-reglas/paso-b.sh` (cambia `allow read: if isMember(sid) || catalogReadsStock(sid);` por `allow read: if isMember(sid);`), correr el workflow y publicar.
   - Repetir el paso 4: la columna de costos tiene que decir "No pude leer el stock".
6. **Marketplace.**
   - Publicar `ronda-development` cuando haya subdominio nuevo.
   - Opcional y gratis: crear un espacio KV en Cloudflare y vincularlo al proyecto de Pages como `GESTION_KV`.
7. **Seguimiento.** Mirar lecturas y escrituras diarias en la consola de Firebase (Uso) durante 2 semanas.

### Qué hay que actualizar después, y dónde

| Qué | Dónde | Cuándo |
| --- | --- | --- |
| Reglas paso A | Firebase de Gestión → Firestore → Reglas | Paso 3 |
| `LEER_STOCK_PUBLICO = "0"` | `worker/wrangler.toml.tpl` (`[vars]`), se publica con `pagos.yml` | Paso 5 |
| Reglas paso B | Firebase de Gestión | Paso 5 |
| `GESTION_KV` (opcional) | Cloudflare → Pages del marketplace | Paso 6 |
| Enlace `FERIA_URL` de `feria.js` | Repo de Gestión | Cuando se defina el subdominio |

### Vuelta atrás

- **Pasos 2-3:** volver a la versión anterior de la app. Los documentos `public/cat*` no tienen datos privados y pueden quedar; si se borran, el catálogo vuelve a leer el stock.
- **Paso B:** publicar de nuevo las reglas del paso A y quitar `LEER_STOCK_PUBLICO`.

## Siguiente: fase 4.2

Plan para aprobar en el repo del marketplace: `docs/FASE-4-2-PLAN.md` (rama `ronda-development`).
