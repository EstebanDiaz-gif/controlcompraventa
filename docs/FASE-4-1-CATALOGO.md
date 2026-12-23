# Fase 4.1 · Catálogo público resumido

Rama: `fase-4-1-catalogo` (Gestión) y `ronda-development` (marketplace). Nada de esto está en `main`, ni en producción, ni en las reglas publicadas.

## Qué cambia

El catálogo web, el cobro con Mercado Pago y el marketplace dejan de leer la colección `stock/` (una lectura por talle, con cantidades exactas y, a veces, con el costo). Leen un resumen que publica la propia app:

| Documento | Contenido | Quién lo escribe |
| --- | --- | --- |
| `stores/{sid}/public/cat` | Cabecera: cantidad de bloques, hash de cada bloque, cantidad de productos, `q` (muestra cantidades), `on` (catálogo encendido), `ih` (huella de `public/info`) | Cualquier dispositivo del equipo |
| `stores/{sid}/public/cat_d{i}` | Productos: clave, nombre, código, categoría, precios (normal, mayorista, anterior), mínimo mayorista, descripción, destacado, talles con stock, `u` (últimas unidades), `nf` (solo catálogo propio), `dm` (ejemplo) | Ídem |
| `stores/{sid}/public/cat_i{i}` | Miniaturas de las fotos | Ídem |

Nunca lleva: costo, proveedor, movimientos, ventas, clientes, caja ni empleados. La cantidad exacta solo va si la tienda activa "Mostrar cuántas unidades quedan" (`public/info.fq`).

Los almacenes no cambian: ya publicaban su lista resumida (`public/lista_*`) y su catálogo nunca leyó el stock.

### Archivos

| Repo | Archivo | Cambio |
| --- | --- | --- |
| Gestión | `catpub.js` (nuevo) | Arma el resumen, lo divide en bloques por tamaño real y publica solo lo que cambió. Sin Firebase: se prueba con node. |
| Gestión | `app.html` | Publicador conectado al listener del stock y de `public/info`; opción por producto "Mostrar solo en mi catálogo (no en el marketplace de Pekeron)"; opción de tienda "Mostrar cuántas unidades quedan". |
| Gestión | `catalogo.html` | Lee el resumen si existe (nunca el stock en ese caso). Sin resumen, lee el stock como hoy. Sin resumen y con el stock cerrado: "El catálogo se está preparando". |
| Gestión | `pedido.js`, `worker/src/index.js` | El cobro con Mercado Pago recalcula el total con el resumen. Variable `LEER_STOCK_PUBLICO=0` apaga la lectura del stock. |
| Gestión | `firestore.rules` | Paso A: el equipo puede escribir `public/cat*` con campos fijos. El stock sigue público (se cierra en el paso B, abajo). |
| Gestión | `verificar-resumen.html` (nuevo) | Página de solo lectura para el propietario: estado del resumen de cada tienda y fichas públicas con costo. |
| Gestión | `sw.js` | `ventas-v280` y `catpub.js` en la copia offline. |
| Marketplace | `functions/api/gestion.js` | Lee solo cabeceras y bloques nuevos (caché por hash, 7 días); `public/info` solo si cambió su huella o cada 6 h; tiendas sin resumen quedan en `pendientes`; refresco cada 15 min; copia compartida opcional en KV (`GESTION_KV`). |
| Marketplace | `js/vistas/producto.js` | "Quedan pocas unidades" en vez de la cantidad. |

### Cuándo se actualiza el resumen

Todos los cambios de stock salen de la app de algún integrante del equipo, y todas las sesiones de la app escuchan la colección completa del stock. El dispositivo que hace el cambio (venta, compra, devolución, ajuste, edición, borrado, importación, traspaso, cambio de precio por lote, carga de fotos) recibe su propia actualización al instante —también sin internet, y la publica al volver la conexión— y publica a los 5 segundos. No depende de abrir una pantalla ni de que entre el administrador.

Revisado en el código: `app.html` (compras, ventas, devoluciones, ajustes, edición, borrado, importación de planilla, destacados), `traspasos.js` (despacho, recepción y cancelación: siempre sobre la sucursal abierta), `demo.js` (productos de ejemplo, marcados `dm`), `almacen.js` (rubro almacén: usa su lista). Ninguna otra página ni el worker escriben el stock.

Detalles:
- Se juntan los cambios de 5 s en una sola publicación; al minimizar o cerrar la app se publica en el momento.
- Antes de escribir se lee la cabecera (1 lectura) y solo se escriben los bloques cuyo hash cambió, más la cabecera.
- Con cantidades ocultas, una venta que no agota un talle ni cruza a "últimas unidades" no escribe nada.
- Si dos dispositivos publican a la vez, gana el último; el siguiente cambio vuelve a dejarlo exacto.
- Apagar el catálogo publica una cabecera con `on: false` y bloques vacíos.

### Tamaño de los bloques

Cada producto va siempre al mismo bloque (hash de su clave). Se mide el tamaño real (JSON en UTF-8) y se duplica la cantidad de bloques hasta que todos entren: 400 KB para productos y 700 KB para fotos, lejos del máximo de 1 MiB de Firestore. Si aun así un bloque de fotos no entrara, se omiten fotos; nunca se corta un documento. Las escrituras van en tandas de hasta 7 MB y 400 documentos (límite de 10 MB por envío).

Medido con el código:

| Tienda | Fichas de stock | Bloques (productos + fotos) | Lecturas por visita al catálogo: antes → ahora |
| --- | --- | --- | --- |
| 100 modelos, 70 % con foto | 300 | 1 + 8 | 300 → 10 |
| 300 modelos, 60 % con foto | 900 | 1 + 32 | 900 → 34 |
| 1000 modelos, 50 % con foto | 3000 | 1 + 128 | 3000 → 130 |

## Pruebas ejecutadas

| Prueba | Resultado |
| --- | --- |
| `node --test catpub.test.js` (resumen sin datos privados, cantidades opcionales, bloque único por cambio, fotos bajo 1 MiB, borrado de bloques sobrantes, publicador, cobro igual que con stock) | 9/9 |
| `node --test worker/index.test.js` (incluye cobro con resumen sin leer stock y bloqueo con `LEER_STOCK_PUBLICO=0`) | 8/8 |
| Suite completa de Gestión | 123 OK; 2 fallas previas sin relación (`access.test.js`, `handlers.test.js` buscan `../lib/`, que no existe en el repo) |
| `pruebas-e2e/catalogo_resumen.py` (Chrome real, Firebase simulado) | 15/15 |
| `pruebas-e2e/verificar_resumen.py` | 3/3 |
| Marketplace `node --test test/*.test.js` | 30/30 |

El catálogo con resumen no lee el stock, oculta lo oculto, no muestra costos, marca "últimas unidades", carga las fotos de `cat_i`, filtra por talle, y sigue funcionando con el stock cerrado.

## Pruebas pendientes

- Reglas en el emulador de Firestore (paso A y paso B): el emulador está bloqueado en este entorno. Correrlas en la compu o en GitHub Actions antes de publicar.
- Recorrido real con Firebase en la rama `pruebas`: venta de un empleado, compra, devolución, traspaso entre sucursales, edición con "solo en mi catálogo", importación de planilla y apagado del catálogo; mirar `public/cat` en la consola después de cada paso.
- Celular sin conexión: vender offline, volver a conectar y comprobar que el resumen se actualiza.
- Cobro con Mercado Pago real con una tienda de prueba que ya tenga resumen.

## Consumo estimado (plan gratis Spark)

Límites diarios compartidos por todos los clientes de Gestión: 50.000 lecturas, 20.000 escrituras, 20.000 borrados; 10 GiB de transferencia por mes.

| Concepto | Antes | Con la fase 4.1 |
| --- | --- | --- |
| Visita a un catálogo de 300 modelos | 900 lecturas | 34 |
| Publicar un cambio (por tienda) | — | 1 lectura + 2 escrituras (bloque + cabecera) |
| Tienda con 30 cambios visibles por día | — | 30 lecturas + 60 escrituras |
| 50 tiendas así | — | 1.500 lecturas + 3.000 escrituras (15 % del límite de escrituras) |
| Tienda que muestra cantidades, 100 ventas por día | — | hasta 100 lecturas + 200 escrituras |
| Marketplace, por refresco | 1 + (2 + fichas de stock) por tienda | 1 + 2 por tienda + bloques nuevos |
| Marketplace, 30 tiendas, refresco cada 15 min, con KV | ~1,3 millones (30 × 300 fichas × 144) | ~6.000 por día (12 %) |
| Marketplace, 30 tiendas, sin KV y 2 ubicaciones de Cloudflare | — | ~12.000 por día (24 %) |
| Marketplace, 100 tiendas, con KV | — | ~20.000 por día (40 %) |

Supuestos: "cambio visible" = producto nuevo, precio, foto, talle agotado o repuesto, cruce a últimas unidades. Los números de Gestión sin marketplace no los conozco: hay que mirar el uso real en la consola de Firebase (Uso y facturación) antes de abrir el marketplace a más tiendas.

Transferencia: el catálogo baja las mismas miniaturas que antes (iban dentro del stock), así que no cambia. El marketplace baja cada bloque una sola vez por hash; lo demás sale de Cloudflare.

Observaciones:
- Sin KV, cada ubicación de Cloudflare refresca por su cuenta. La caché de Cloudflare (`caches.default`) además no funciona en `*.pages.dev`, solo con dominio propio. Mientras el marketplace no tenga subdominio, conviene el KV (gratis: 100.000 lecturas y 1.000 escrituras por día; el marketplace usa ~96 escrituras). Requiere crear el espacio KV y vincularlo como `GESTION_KV` en el proyecto de Pages: no lo hice.
- Más de ~80 tiendas: pasar la huella de cada tienda a `feria/{sid}` para que un refresco cueste 1 lectura por tienda en vez de 2 (cambio para la fase 4.2).

## Hallazgo de seguridad (condición 1)

- Las reglas publicadas dejan leer sin cuenta todo el stock de una tienda con catálogo activado (salvo almacenes). Lo comprobé en producción con lectura pública: tu tienda (`kvku2jzkrf`) expone ~175 fichas con cantidades, ninguna con costo.
- El costo puede volver al stock público en dos casos: una compra, importación o traspaso hechos mientras la app todavía no terminó de leer `costos/` (`COSTOK` falso: se guarda `c` en el stock), y tiendas cuyo administrador no abrió la app desde que se movieron los costos. En los dos casos lo corrige el administrador al entrar.
- No pude revisar otras tiendas: sin cuenta no se pueden listar. `verificar-resumen.html` lo revisa en todas, con tu sesión de propietario.
- Solución de fondo: paso B (cerrar el stock).

## Migración (gradual, verificable y reversible)

Cada paso necesita tu aprobación. Ninguno se ejecutó.

1. **Probar en `pruebas`.** Pasar la rama a `pruebas`, abrir la app con una tienda de prueba y hacer el recorrido de "Pruebas pendientes".
2. **Publicar la app** (`main`, con aprobación). Desde ese momento, al abrir la app de cualquier tienda con catálogo, un administrador publica el resumen (las reglas actuales ya le permiten escribir `public/*`). El catálogo usa el resumen donde existe y el stock donde todavía no.
3. **Publicar las reglas del paso A** (el `firestore.rules` de esta rama). Desde ahí también publican los empleados.
4. **Verificar.** Abrir `pekeronapp.com/verificar-resumen.html` con la cuenta de propietario: todas las tiendas en "Al día" y ninguna ficha pública con costo. Esperar al menos una semana para que todas abran la app.
5. **Paso B: cerrar el stock.** En el worker, definir `LEER_STOCK_PUBLICO=0`. En `firestore.rules`:

   ```
   match /stock/{id} {
     allow read: if isMember(sid);
   ```

   (borrar `|| catalogReadsStock(sid)` y la función `catalogReadsStock`). Publicar, probar en el emulador y repetir el paso 4: la columna de costos debe dar "No pude leer el stock".
6. **Seguimiento.** Mirar lecturas y escrituras diarias en la consola de Firebase durante 2 semanas.

**Vuelta atrás:**
- Pasos 2-3: volver a la versión anterior de la app. Los documentos `public/cat*` quedan (no tienen datos privados) y el catálogo los sigue usando; si se quiere el comportamiento anterior, se borran y el catálogo vuelve a leer el stock.
- Paso B: publicar las reglas del paso A (stock público otra vez) y quitar `LEER_STOCK_PUBLICO`.
- El marketplace muestra solo tiendas con resumen: sin resumen, no hay respaldo con el stock.

## Propuesta para las fases 4.2 y 4.3 (no implementada)

Usuario verificador (opción B), con estos controles:

- **Permisos mínimos.** El verificador es una cuenta del proyecto del marketplace con el claim `verificador: true`, asignado una vez con un script local (Admin SDK) y sin ningún otro permiso. Las reglas solo le permiten escribir `vinculos/{uid}` con los campos `sid`, `slug`, `estado`, `verificadoEn`, `vence`. En Gestión no tiene cuenta ni permisos: lee lo público.
- **Validación de identidad.** El vínculo exige dos pruebas independientes: el vendedor inicia el pedido desde su cuenta del marketplace (`vinculos/{uid}` pendiente, escrito por él con su `uid` de Firebase Auth) y un **administrador** de la tienda lo acepta en Gestión, que guarda ese `uid` en `feria/{sid}.fu` (la regla de `feria/` ya exige `isAdmin`). La función de Cloudflare compara los dos lados y recién ahí el verificador marca `estado: verificado`. Para que el vendedor no pueda poner el `uid` de otro, el pedido incluye un código de 6 dígitos que se muestra en el marketplace y el administrador lo tipea en Gestión.
- **Revocación efectiva.** El vínculo vence a los 7 días y se renueva solo si los dos lados siguen coincidiendo. Apagar la tienda en Gestión, quitar `fu` o desvincular desde el marketplace lo corta en la siguiente comprobación; las reglas rechazan ofertas con `vence` pasado aunque nadie haya revisado. La contraseña del verificador se puede rotar sin tocar a los comercios.
- **Comprobación del producto ofertado.** La oferta guarda `producto: g-{sid}-{clave}`. La regla `ofertaValida` acepta productos `g-` solo si `vinculos/{uid}` está verificado, vigente y con el mismo `sid`. Antes de crear la oferta, la función de Cloudflare confirma que la clave existe en el resumen publicado (`cat_d*`), con stock y sin `nf`, y guarda en la oferta su hash de bloque. Si el producto desaparece del resumen, la oferta se marca "Ya no disponible".
- **Secreto.** La contraseña del verificador vive solo como secreto de Cloudflare; nunca en el navegador ni en el repo.
