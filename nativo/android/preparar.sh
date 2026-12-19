#!/usr/bin/env bash
# Arma el proyecto de Android (lo genera Capacitor) y le agrega lo de Pekeron: plugin de la tiketera,
# permisos e ícono. Se corre en GitHub Actions; el proyecto generado no se guarda en el repo.
set -euo pipefail
cd "$(dirname "$0")"
npm install --no-audit --no-fund
# Versión: el número de compilación de GitHub Actions. Va en el user agent ("PekeronApp/N") para que la web
# sepa qué versión de la app tiene el equipo y ofrezca actualizar cuando hay una nueva.
V=${GITHUB_RUN_NUMBER:-1}
node -e 'const f="capacitor.config.json",c=require("./"+f);c.android.appendUserAgent="PekeronApp/"+process.argv[1];require("fs").writeFileSync(f,JSON.stringify(c,null,2))' "$V"
[ -d android ] || npx cap add android
npx cap sync android
PKG=android/app/src/main/java/com/pekeron/app
mkdir -p "$PKG"
cp java/MainActivity.java java/TiketeraPlugin.java "$PKG/"
MAN=android/app/src/main/AndroidManifest.xml
PERMS='    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />\n    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />\n    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-feature android:name="android.hardware.bluetooth" android:required="false" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />'
grep -q BLUETOOTH_CONNECT "$MAN" || sed -i "s#</manifest>#$PERMS\n</manifest>#" "$MAN"
# Ícono: el de Pekeron en todos los tamaños (se saca el ícono adaptable de Capacitor).
RES=android/app/src/main/res
command -v convert >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick >/dev/null; }
rm -f "$RES"/mipmap-anydpi-v26/ic_launcher*.xml
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  n=${d%%:*}; s=${d##*:}
  convert ../../icon-512.png -resize ${s}x${s} "$RES/mipmap-$n/ic_launcher.png"
  convert ../../icon-512.png -resize ${s}x${s} "$RES/mipmap-$n/ic_launcher_round.png"
  rm -f "$RES/mipmap-$n/ic_launcher_foreground.png"
done
# Cada APK nueva se instala encima de la anterior (mismo número que el user agent).
sed -i -E "s/versionCode [0-9]+/versionCode $V/; s/versionName \"[^\"]+\"/versionName \"1.0.$V\"/" android/app/build.gradle
