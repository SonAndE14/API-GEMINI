# web-llm-bridge

API local **compatible con OpenAI** que usa las interfaces web de **Gemini** (gemini.google.com) y **ChatGPT** (chatgpt.com) a través de un navegador real controlado con Playwright, con sesiones persistentes por plataforma.

Así puedes usar tus cuentas web desde OpenCode (o cualquier cliente compatible con OpenAI) sin claves de API oficiales.

---

## 1. El símil con WhatsApp Web

WhatsApp Web funciona así: la página abre un **WebSocket** contra el servidor de WhatsApp, el teléfono autoriza el emparejamiento con un **código QR** y el cliente guarda las credenciales de sesión (librerías como Baileys hacen esto). Después ya no hace falta el QR: se reutiliza la sesión guardada.

Gemini y ChatGPT **no** ofrecen un WebSocket público ni un protocolo documentado. Su web habla HTTPS interno con cookies de sesión, tokens y protección anti-bot (Cloudflare). Reimplementar esos endpoints internos es frágil y choca con el anti-bot.

Este proyecto hace el equivalente a **guardar la sesión del QR**: mantiene un perfil de navegador persistente por plataforma (cookies y localStorage en `profiles/`). En vez de reimplementar el protocolo, conduce el navegador real y expone las respuestas como una API estilo OpenAI.

## 2. Arquitectura

```
OpenCode / curl / cualquier cliente OpenAI
        │  HTTP  (http://127.0.0.1:3210/v1)
        ▼
┌─────────────────────────────────────────────┐
│ web-llm-bridge (Express)                     │
│  /v1/chat/completions  (JSON o SSE)          │
│  cola: 1 petición a la vez por proveedor     │
└──────────────┬──────────────────────────────┘
               │ Playwright
     ┌─────────┴──────────┐
     ▼                    ▼
perfil Gemini        perfil ChatGPT
profiles/gemini/     profiles/chatgpt/
(gemini.google.com)  (chatgpt.com)
```

Cada petición abre un chat nuevo y aplana el historial de mensajes en un solo prompt, porque las webs no tienen una API con contexto por conversación.

## 3. Requisitos

- Node.js 20 o superior (probado con 22).
- Navegador de Playwright: `npx playwright install chromium` (en esta máquina ya está instalado).
- Opcional: Google Chrome instalado (`BROWSER_CHANNEL=chrome`).

## 4. Instalación

```powershell
npm install
```

## 5. Iniciar sesión (una vez por plataforma)

```powershell
npm run login -- gemini
npm run login -- chatgpt
```

Se abre una ventana de navegador:

1. Inicia sesión normalmente con tu cuenta (Google / OpenAI), incluido el 2FA si lo pides.
2. Espera a que cargue la interfaz de chat.
3. Vuelve a la terminal y pulsa Enter.

La sesión queda guardada en `profiles/<plataforma>/`. **Trátala como una contraseña**: no la subas a git (ya está en `.gitignore`) ni la compartas.

> Sin iniciar sesión también funciona en modo invitado (con límites). Para usar tu cuenta y tu historial, haz el login.
>
> No tengas el servidor arrancado mientras haces login: el perfil del navegador queda bloqueado por el proceso del servidor.

## 6. Arrancar la API

```powershell
npm run serve
# web-llm-bridge listening on http://127.0.0.1:3210
# OpenAI-compatible base URL: http://127.0.0.1:3210/v1
```

| Método | Ruta                      | Descripción                             |
|--------|---------------------------|-----------------------------------------|
| GET    | `/health`                 | Estado del servicio                     |
| GET    | `/v1/models`              | `gemini-web`, `chatgpt-web`            |
| POST   | `/v1/chat/completions`    | Chat (JSON o `stream: true` para SSE)   |

Ejemplo:

```powershell
curl http://127.0.0.1:3210/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -d "{\"model\":\"gemini-web\",\"messages\":[{\"role\":\"user\",\"content\":\"Hola, ¿quién eres?\"}]}"
```

O desde la terminal, sin servidor:

```powershell
npm run ask -- chatgpt "Explícame qué es un WebSocket"
```

## 7. Usarlo desde OpenCode

Añade el bloque de `opencode.example.json` a tu configuración (`C:\Users\sonyx\.config\opencode\opencode.jsonc` o un `opencode.json` del proyecto):

```json
{
  "provider": {
    "web-llm-bridge": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Web LLM Bridge",
      "options": {
        "baseURL": "http://127.0.0.1:3210/v1",
        "apiKey": "not-needed"
      },
      "models": {
        "gemini-web": { "name": "Gemini (web)" },
        "chatgpt-web": { "name": "ChatGPT (web)" }
      }
    }
  }
}
```

Con el servidor arrancado, los modelos aparecen como `web-llm-bridge/gemini-web` y `web-llm-bridge/chatgpt-web`.

## 8. Configuración

| Variable          | Por defecto     | Descripción                                                        |
|-------------------|-----------------|--------------------------------------------------------------------|
| `PORT`            | `3210`         | Puerto HTTP                                                        |
| `HOST`            | `127.0.0.1`    | Interfaz de escucha                                                |
| `HEADLESS`        | automático      | `1` = sin ventana, `0` = navegador visible                         |
| `HEADED_VISIBLE`  | `0`            | `1` = mostrar la ventana cuando corre en modo headed               |
| `BROWSER_CHANNEL` | Chromium        | `chrome` = usar el Chrome instalado                                |
| `CHAT_TIMEOUT_MS` | `240000`        | Tiempo máximo por respuesta                                        |
| `STABLE_MS`       | `2500`          | Tiempo que el texto debe quedarse quieto para darlo por terminado  |
| `PROFILE_DIR`     | `./profiles`    | Carpeta de perfiles de sesión                                      |

Por defecto **Gemini corre headless** y **ChatGPT corre en Chrome headed** (Cloudflare bloquea el modo headless), con la ventana colocada fuera de pantalla.

## 9. Limitaciones y avisos

- **Términos de servicio**: automatizar las webs de Google/OpenAI puede ir contra sus ToS. Úsalo con tus propias cuentas y bajo tu responsabilidad. No está pensado para abuso ni para saltarse límites.
- **Selectores frágiles**: si cambian el HTML, hay que actualizar las constantes en `src/providers/gemini.ts` y `src/providers/chatgpt.ts`. Usa `npx tsx scripts/debug-page.ts chatgpt` (o `gemini`) para inspeccionar la página.
- **Sin contexto nativo entre peticiones**: cada petición abre un chat nuevo y aplana el historial. Conversaciones muy largas consumen la ventana de contexto del modelo web.
- **Streaming aproximado**: el SSE se emite cuando la respuesta ya está completa; no es token a token.
- **Una petición a la vez por proveedor** (cola interna).
- **Modo invitado**: funciona sin login, pero con límites y sin tu historial. Para tu cuenta, haz `npm run login`.
- **Cloudflare**: si aparece un reto, ejecuta con `HEADLESS=0` y complétalo una vez en la ventana.

## 10. Estructura

```
src/
  index.ts          CLI: serve | login | ask
  server.ts         API HTTP compatible con OpenAI (JSON + SSE)
  browser.ts        Perfil persistente de Playwright y cola por proveedor
  config.ts         Variables de entorno
  login.ts          Apertura del navegador para iniciar sesión
  providers/
    gemini.ts       Selectores y flujo de gemini.google.com
    chatgpt.ts      Selectores y flujo de chatgpt.com
    shared.ts       Espera de respuesta estable, detección de Cloudflare
scripts/
  smoke.ts          Prueba de rutas sin navegador
  smoke-chat.ts     Prueba completa: API -> navegador -> respuesta
  debug-page.ts     Volcado de URL/título/texto/DOM de una plataforma
  debug-gemini.ts   Depuración del envío en Gemini
opencode.example.json
```
