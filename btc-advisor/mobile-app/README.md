# btc-advisor mobile (Android)

App Android mínima que envuelve en un WebView la misma señal que da `btc-advisor/advise.py`
(y el skill `btc-trader`), para verla desde el teléfono sin pasar por Claude Code. **No es un
bot ni coloca órdenes** — solo muestra el BUY/SELL/HOLD, la confianza, el razonamiento, el mood
de mercado y, si la señal es BUY, los niveles de stop-loss/take-profit y el risk gate. Las
decisiones y la ejecución siguen siendo manuales, igual que en el resto del proyecto.

No se commitea el `.apk` compilado — solo el proyecto. Compilalo vos con los pasos de abajo
(unos 2-3 minutos la primera vez).

## Arquitectura

```
teléfono (WebView) --HTTP (LAN)--> api_server.py (FastAPI, en tu computadora) --> advise.py
```

`api_server.py` (en `btc-advisor/`, un nivel arriba de esta carpeta) expone por HTTP la misma
lógica de `advise.py`: un `GET /api/signal` corre una pasada completa (indicadores + mood +
Ollama + risk gate) y devuelve el mismo JSON que ya se guarda en `data/advice_log.jsonl`. El
teléfono y la computadora deben estar en la **misma red Wi-Fi/LAN** — esto no sale a internet,
ni falta que lo haga.

La app es un proyecto [Capacitor](https://capacitorjs.com/): la página real vive en `www/`
(HTML/CSS/JS plano, sin build step) y Capacitor la empaqueta en el proyecto nativo Android de
`android/`.

## 1. Levantar el backend

En la computadora, con el venv de `btc-advisor` ya instalado (`pip install -r requirements.txt`,
que ahora incluye `fastapi` y `uvicorn`):

```bash
cd btc-advisor
source venv/bin/activate
uvicorn api_server:app --host 0.0.0.0 --port 8787
```

`--host 0.0.0.0` es necesario para que el teléfono (no solo `localhost`) pueda llegar a este
puerto. Anotá la IP LAN de la computadora (`ip -4 addr` / `ipconfig`), por ejemplo
`192.168.1.50` — vas a escribir `http://192.168.1.50:8787` en la app.

Si tu firewall bloquea conexiones entrantes al puerto 8787, abrilo para la red local.

## 2. Compilar el APK

Requisitos: Node.js + npm, JDK 17+, [Android SDK](https://developer.android.com/studio) (alcanza
con las *command-line tools* + `platform-tools` + un `platforms;android-XX`, no hace falta
Android Studio completo). Configurá `ANDROID_HOME` o escribí `android/local.properties` con
`sdk.dir=/ruta/a/tu/Android/Sdk`.

```bash
cd btc-advisor/mobile-app
npm install
npx cap sync android        # copia www/ al proyecto nativo
cd android
./gradlew assembleDebug
```

El `.apk` queda en `android/app/build/outputs/apk/debug/app-debug.apk` (no se commitea, ver
`.gitignore` de esta carpeta).

## 3. Instalar y correr en el teléfono

Con el teléfono conectado por USB y "Depuración USB" activada (Opciones de desarrollador):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

O copiá el `.apk` al teléfono por cualquier medio (cable, Drive, etc.) y abrilo ahí — Android va
a pedir permiso para "instalar apps de orígenes desconocidos" la primera vez, porque no está
firmado para Play Store (es un build debug para uso personal).

Al abrir la app por primera vez, tocá el ícono ⚙️ y escribí la URL del backend
(`http://IP_DE_TU_COMPUTADORA:8787`). Guardá, y tocá "Consultar señal".

## Notas

- Cada consulta puede tardar hasta ~45s (lo mismo que `advise.py` por CLI: indicadores + mood +
  Ollama). No tiene sentido pedirla más seguido que cada 5 minutos — una vela de 5m solo cierra
  cada 5 minutos, ver el `CLAUDE.md` del repo.
- El checkbox "Auto-refrescar cada 5 min" solo refresca mientras la app está abierta en primer
  plano; no hay notificaciones push ni servicio en segundo plano.
- Para reinstalar después de cambiar algo en `www/`: repetí `npx cap sync android` y
  `./gradlew assembleDebug`.
- Modificar `capacitor.config.json` (nombre de la app, `appId`, etc.) y correr `npx cap sync`
  de nuevo para que tome efecto.
