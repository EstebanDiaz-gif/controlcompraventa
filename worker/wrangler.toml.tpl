# Servidor de pagos de Pekeron. Este archivo lo completa solo la publicación automática (.github/workflows/pagos.yml).
name = "pekeron-pagos"
main = "src/index.js"
compatibility_date = "2025-01-01"
workers_dev = true

[vars]
FB_PROJECT = "controlcompraventa"
FB_API_KEY = "AIzaSyDvPJSTst4xGQtzIegLkpftpi7sN6r78b4"
ORIGINS = "https://pekeronapp.com,https://www.pekeronapp.com,https://estebandiaz-gif.github.io,https://pekeron-pruebas.pages.dev,http://localhost:8766"
OWNER_UIDS = "MgqYIhoyV2gHVluyQBtz8A3LZsw1,w2jqVcijMyOytIdFqw2lPhPxQxr1"
# Promos por email (Brevo): remitente verificado en Brevo y tope de mails por día entre todos los locales
MAIL_FROM = "promos@pekeronapp.com"
MAIL_DIA = "300"

# Avisos de vencimiento y suspensión automática: 9, 12, 15 y 18 hs de Argentina
[triggers]
crons = ["0 12,15,18,21 * * *"]

[[kv_namespaces]]
binding = "MP"
id = "__KV_ID__"

# R2-INICIO  Videos de las historias del catálogo (media.js). La publicación crea el bucket si falta; si no puede, saca este bloque.
[[r2_buckets]]
binding = "MEDIA"
bucket_name = "pekeron-media"
# R2-FIN
