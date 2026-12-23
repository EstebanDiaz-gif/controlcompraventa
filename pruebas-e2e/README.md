# Pruebas en navegador sin red (fase 4.1)

Firebase se reemplaza por `stub/` (base de datos en memoria), así que no tocan datos reales.

```
node pruebas-e2e/datos.mjs /ruta/a/una/foto.jpg > /tmp/cat-datos.json
python3 -m http.server 8090          # desde la raíz del repo
python3 pruebas-e2e/catalogo_resumen.py
python3 pruebas-e2e/verificar_resumen.py
```

Necesitan Python con Playwright y Google Chrome en `/usr/bin/google-chrome`.
