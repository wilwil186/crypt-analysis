# btc-advisor mobile (Android)

**Descargar en el teléfono:** abrí
<https://github.com/wilwil186/crypt-analysis/raw/main/btc-advisor.apk> desde el navegador del
celular e instalalo (Android pide permitir apps de origen desconocido).

App Android **standalone**: no depende de tu computadora, ni de un backend propio, ni de Ollama, ni
de una API key. Lleva al teléfono las dos skills de Claude Code del proyecto, pero con un modelo
abierto (Qwen) en lugar de Claude:

- **`btc-trader`**: trae velas de Binance, Fear&Greed y 4 feeds RSS, calcula indicadores y score en
  JavaScript (EMA9/21, RSI14, MACD, Bollinger, ATR14 + sentimiento VADER) y Qwen da el veredicto
  BUY/SELL/HOLD con su razón.
- **`btc-timemachine`**: simula 10.000 caminos con las velas recientes desde la entrada actual. Corre
  sola en cada análisis.

Funciona con **BTC/USDC y XRP/USDC** (`SYMBOLS` en `config.js`) y **siempre termina en una orden OCO**:
comprar a mercado y poner la OCO enseguida, o proteger con una OCO lo que ya tenés. Nunca propone
entradas Stop Limit. Dar siempre la OCO no es recomendar siempre la compra: solo dice "Comprá" si
coinciden la señal BUY, el risk gate PASS y Time Machine por encima del empate con comisiones.

También se le pueden hacer preguntas a Qwen sobre el análisis en pantalla. Calcula
siempre el stop-loss/take-profit (por ATR) y el risk gate PASS/BLOCK. **No es un bot ni coloca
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
                                                    --> oai.endpoints.kepler.ai.cloud.ovh.net (Qwen)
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
  que `services/signal_service.py`. Es también el respaldo cuando la IA no responde.
- **`www/js/llm.js`** — Qwen en el nivel anónimo de OVHcloud AI Endpoints, el mismo que usa
  [TutorIA](https://github.com/wilwil186/TutorIA-Conversacional): sin cuenta ni clave, 2 peticiones
  por minuto por IP y **1000 caracteres por petición** (tenerlo en cuenta al tocar los prompts).
  Como en `advise.py`, la IA tiene la última palabra sobre la señal, nunca sobre los precios; la app
  avisa si se aparta del score. Si falla, muestra el veredicto del score y lo dice. No se envían el
  capital ni el tamaño de la posición. **El modelo no corre en el teléfono**: hace falta internet, y
  si OVHcloud cambia o quita el acceso anónimo, hay que cambiar la dirección o el modelo ahí.
- **`www/js/timemachine.js`** — port de `timemachine.py`. Los porcentajes coinciden con Python salvo
  ruido de muestreo (otro generador aleatorio). El historial depende de la temporalidad:
  `historyDays` en `config.js`.
- **`www/js/oco.js`** — arma la OCO con los nombres de campo de Binance (TP Limit, SL Trigger, SL Limit,
  Amount), redondeada a los decimales de cada par y descontando la comisión de la compra. También
  decide si recomienda comprar y calcula el panorama (score en 15m/1h/4h/1d y promedios de 50 y 200 días).
- **`www/js/entries.js`** — "¿Cuándo comprar?": dos puntos con velas diarias (cierre sobre el promedio de 50
  días; zona de 1 ATR sobre el mínimo de 60 días cuando deja de caer), probados en vivo con todo el
  historial del par. Al 2027-01-01 ninguno demuestra ventaja en BTC; la pantalla muestra ese resultado.
- **`www/js/levels.js`** / **`www/js/risk.js`** — niveles SL/TP por ATR y risk gate PASS/BLOCK,
  igual que `services/levels.py` / `services/risk.py`. El conteo de "operaciones del día" usa un
  log en `localStorage` en vez de `data/advice_log.jsonl` (que vivía en la computadora).

Las fórmulas de indicadores, score, niveles y riesgo se verificaron número por número contra las funciones Python equivalentes antes de
publicarse (mismos indicadores, mismo score, mismos niveles, mismo risk gate, mismo compound de
VADER).

`advise.py` + `api_server.py` (en `btc-advisor/`) siguen existiendo como alternativa de
escritorio/CLI, con el modelo abierto corriendo en tu propia computadora (Ollama) — pero la app Android ya **no los usa ni depende de ellos**.

## Versión web

Es el mismo `www/`, sin compilar nada: `npm run web` y abrí <http://localhost:8080>. La única
diferencia es que el navegador bloquea los feeds RSS (CORS), así que ahí el score no incluye noticias.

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

Abrí la app, elegí la temporalidad en el menú (de 5 min a diaria; la
pregunta cada vez que se abre) y tocá "Analizar y darme la OCO" — no hace falta ninguna configuración previa. El ícono ⚙️
solo deja ajustar el capital total y el % de riesgo por operación que usa el risk gate (por
defecto $1000 y 1%, igual que `config.py`).

## Notas

- Cada consulta tarda unos segundos (klines + Fear&Greed + 4 feeds RSS + Qwen; hasta un minuto más si se llegó al límite de la IA).
  No tiene sentido pedirla más seguido que la duración de la vela elegida, ver el `CLAUDE.md` del
  repo.
- Los pesos y umbrales del score son los mismos en todas las temporalidades: se pensaron para velas
  de 5m y no están calibrados para las demás.
- El checkbox "Auto-refrescar" consulta una vez por vela (cada hora en 4h y la diaria) y solo refresca mientras la app está abierta en primer
  plano; no hay notificaciones push ni servicio en segundo plano.
- Alguno de los 4 feeds RSS puede fallar o estar caído en un momento dado; `mood.js` sigue con
  los demás y no corta la consulta completa (igual que `mood_service.py`).
- Para reinstalar después de cambiar algo en `www/`: repetí `npx cap sync android` y
  `./gradlew assembleDebug`.
- Modificar `capacitor.config.json` (nombre de la app, `appId`, etc.) y correr `npx cap sync`
  de nuevo para que tome efecto.
