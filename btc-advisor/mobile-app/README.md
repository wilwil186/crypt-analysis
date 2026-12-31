# btc-advisor mobile (Android)

App Android **100% standalone**: no depende de tu computadora, ni de un backend, ni de Ollama.
Todo corre en el teléfono — llama directo a Binance, Fear&Greed y 4 feeds RSS de noticias desde
el propio dispositivo, calcula los indicadores y el score en JavaScript, y decide
BUY/SELL/HOLD con el mismo score determinístico que usa `btc-advisor/advise.py` (EMA9/21, RSI14,
MACD, Bollinger, ATR14 + Fear&Greed + sentimiento VADER de noticias). Si la señal es BUY, calcula
también el stop-loss/take-profit (por ATR) y el risk gate PASS/BLOCK. **No es un bot ni coloca
órdenes** — vos decidís y ejecutás manualmente.

Solo requiere que el teléfono tenga internet (datos móviles o Wi-Fi, cualquiera). No necesita
que ninguna computadora esté prendida.

No se commitea el `.apk` compilado — solo el proyecto (salvo que se te haya pedido lo contrario
en el repo raíz, ver `../../btc-advisor.apk`). Para recompilarlo, seguí los pasos de abajo.

## Arquitectura

```
teléfono (WebView, JS) --HTTPS, directo a internet--> api.binance.com
                                                    --> api.alternative.me (Fear&Greed)
                                                    --> cointelegraph.com / coindesk.com /
                                                        cryptoslate.com / decrypt.co (RSS)
```

Sin servidor intermedio. Las llamadas HTTP las hace el plugin nativo `CapacitorHttp` (parte del
core de Capacitor, habilitado en `capacitor.config.json`), que corre fuera del WebView y por eso
no choca con CORS al pegarle directo a esos dominios desde el teléfono.

- **`www/js/binance.js`** — klines públicas de Binance (`GET /api/v3/klines`), sin API key.
- **`www/js/indicators.js`** — EMA/RSI/MACD/Bollinger/ATR, mismas fórmulas que
  `services/indicators.py`, portadas a JS puro.
- **`www/js/mood.js`** — Fear&Greed Index + sentimiento de noticias (VADER sobre los mismos 4
  feeds RSS que `services/mood_service.py`), cacheado en `localStorage` con el mismo TTL de 30
  min (no tiene sentido releer noticias en cada consulta). El analizador VADER es
  `www/vendor/vaderSentiment.bundle.js` ([vader-sentiment](https://www.npmjs.com/package/vader-sentiment),
  puerto JS fiel de la librería Python), con el léxico embebido — nada de red adicional.
- **`www/js/signal.js`** — score técnico + ajuste por sentimiento + umbral BUY/SELL/HOLD, igual
  que `services/signal_service.py`. **No usa ningún LLM**: antes esto se lo pedía a Ollama; acá
  el veredicto y la razón salen directo del score con una plantilla de texto, porque el score ya
  era la parte determinística y confiable (el `CONFIANZA` del LLM nunca fue una probabilidad
  calibrada, ver `CLAUDE.md` del repo).
- **`www/js/levels.js`** / **`www/js/risk.js`** — niveles SL/TP por ATR y risk gate PASS/BLOCK,
  igual que `services/levels.py` / `services/risk.py`. El conteo de "operaciones del día" usa un
  log en `localStorage` en vez de `data/advice_log.jsonl` (que vivía en la computadora).

Las fórmulas se verificaron número por número contra las funciones Python equivalentes antes de
publicarse (mismos indicadores, mismo score, mismos niveles, mismo risk gate, mismo compound de
VADER).

`advise.py` + `api_server.py` (en `btc-advisor/`) siguen existiendo como alternativa de
escritorio/CLI si en algún momento se quiere volver a usar Ollama para una razón en lenguaje
natural más rica — pero la app Android ya **no los usa ni depende de ellos**.

## Compilar el APK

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

El `.apk` queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Instalar y correr en el teléfono

Con el teléfono conectado por USB y "Depuración USB" activada (Opciones de desarrollador):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

O copiá el `.apk` al teléfono por cualquier medio (cable, Drive, etc.) y abrilo ahí — Android va
a pedir permiso para "instalar apps de orígenes desconocidos" la primera vez, porque no está
firmado para Play Store (es un build debug para uso personal).

Abrí la app, elegí la temporalidad en el menú (velas de 5 min, 15 min, 30 min o diarias; la
pregunta cada vez que se abre) y tocá "Consultar señal" — no hace falta ninguna configuración previa. El ícono ⚙️
solo deja ajustar el capital total y el % de riesgo por operación que usa el risk gate (por
defecto $1000 y 1%, igual que `config.py`).

## Notas

- Cada consulta tarda unos segundos (klines + Fear&Greed + 4 feeds RSS, todo desde el teléfono).
  No tiene sentido pedirla más seguido que la duración de la vela elegida, ver el `CLAUDE.md` del
  repo.
- Los pesos y umbrales del score son los mismos en todas las temporalidades: se pensaron para velas
  de 5m y no están calibrados para 15m, 30m ni diarias.
- El checkbox "Auto-refrescar" consulta una vez por vela (cada hora en la diaria) y solo refresca mientras la app está abierta en primer
  plano; no hay notificaciones push ni servicio en segundo plano.
- Alguno de los 4 feeds RSS puede fallar o estar caído en un momento dado; `mood.js` sigue con
  los demás y no corta la consulta completa (igual que `mood_service.py`).
- Para reinstalar después de cambiar algo en `www/`: repetí `npx cap sync android` y
  `./gradlew assembleDebug`.
- Modificar `capacitor.config.json` (nombre de la app, `appId`, etc.) y correr `npx cap sync`
  de nuevo para que tome efecto.
