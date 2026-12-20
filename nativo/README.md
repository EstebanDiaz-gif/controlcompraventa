# Apps de Pekeron (Android y Windows)

Las dos apps abren la misma Pekeron de siempre (https://pekeronapp.com/app.html): no tienen copia propia
de la app, así que cada cambio que se publica en la web les llega solo. Lo único que agregan es lo que el
navegador no puede hacer: **imprimir directo en la tiketera, sin la ventana de impresión**.

- `android/`: app de Android con Capacitor. Imprime por Bluetooth (plugin `Tiketera`, en `java/`).
- `windows/`: app de Windows con Electron. Imprime en la impresora instalada (la tiketera), sin preguntar.

Se compilan con GitHub Actions (`.github/workflows/apps.yml`) y quedan para bajar en la release `apps`
del repo. iPhone no tiene app: sigue usando la web.

La web (ticket.js) se da cuenta sola si está dentro de una de las apps; en el navegador imprime como siempre.

## Firma de la app de Android
Sin los secretos `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASS` y `ANDROID_KEY_PASS`, la APK se firma con una
clave de prueba que cambia en cada compilación: sirve para probar, pero para instalar una versión nueva hay que
desinstalar la anterior. Antes de dársela a los clientes hay que crear una clave fija y guardarla en esos secretos
(el repo es público: la clave nunca va en el repo).

Desde dic 2026 la APK se firma con la clave fija de Pekeron (secretos cargados).
