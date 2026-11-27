# MultiChat Voice Reader

Aplicación de escritorio para Windows 10/11 que recibe el chat de Kick y, opcionalmente, TikTok LIVE mediante TikFinity Desktop. Filtra y prioriza mensajes, los convierte en voz y permite escucharlos en privado o enviarlos a OBS mediante un cable de audio virtual. También incluye una Browser Source para mostrar el chat.

> Kick usa exclusivamente su API pública oficial y webhooks firmados. TikTok puede conectarse mediante el WebSocket local documentado por TikFinity, cuya fuente es **no oficial** y requiere tener TikFinity Desktop abierto. MultiChat no incluye ni implementa el conector interno de TikTok. YouTube Live y Twitch permanecen deshabilitados hasta disponer de acceso oficial autorizado. No hay conexiones simuladas.

## Instalar sin programar

1. Abre la [release v0.1.0](https://github.com/Crissxxj/multichat-voice-reader/releases/tag/v0.1.0) y descarga `MultiChat-Voice-Reader-0.1.0-Setup.exe` y `SHA256SUMS.txt`.
2. Comprueba la integridad de la descarga en PowerShell desde la carpeta donde guardaste ambos archivos:
   ```powershell
   $expected = (Get-Content .\SHA256SUMS.txt).Split(' ')[0].ToUpperInvariant()
   $actual = (Get-FileHash -Algorithm SHA256 .\MultiChat-Voice-Reader-0.1.0-Setup.exe).Hash
   if ($actual -ne $expected) { throw 'El instalador no coincide con SHA256SUMS.txt; no lo ejecutes.' }
   'SHA-256 correcto'
   ```
3. Ejecuta el instalador y elige la carpeta de instalación. No necesita permisos de administrador.
4. Abre **MultiChat Voice Reader**. El asistente de tres pasos te guiará por **Voz → Kick → OBS**.
5. Prueba la voz seleccionada antes de conectar el canal. Puedes omitir el asistente y repetirlo después desde la interfaz.

**El instalador v0.1.0 no tiene firma Authenticode.** Windows SmartScreen u otro antivirus pueden mostrar una advertencia. El SHA-256 verifica que el archivo no cambió respecto al publicado, pero no acredita al editor ni sustituye una firma. Descárgalo únicamente del enlace anterior y no desactives Windows Defender ni añadas exclusiones. La compilación, las pruebas y las instrucciones para una futura firma se describen en [RELEASING.md](RELEASING.md).

## Funciones implementadas

- Asistente inicial persistente, valores predeterminados y selección automática de una voz española instalada.
- Electron + React + TypeScript con `contextIsolation`, `sandbox` y sin Node en el renderer.
- Conector Kick oficial:
  - App Access Token mediante OAuth 2.1 Client Credentials.
  - Suscripción oficial a `chat.message.sent` v1.
  - Webhook firmado, control de antigüedad e idempotencia.
  - Autorización por suscripción, versión y canal antes de aceptar cada mensaje.
  - Reconexión y renovación de la suscripción.
- Puente opcional TikTok mediante TikFinity Desktop:
  - WebSocket local documentado y limitado a `127.0.0.1:21213`.
  - Validación de eventos, compatibilidad con payloads actuales/anteriores y reconexión controlada.
  - Solo comentarios; otros eventos se ignoran. Fuente no oficial claramente identificada.
- Cloudflare Quick Tunnel integrado: descarga oficial bajo demanda, SHA-256 fijado y comprobación HTTPS real antes de mostrar el estado **Activo**.
- Cola TTS con prioridades, pausa, reanudación, silencio, omisión y vaciado.
- Filtros de usuarios, palabras, longitud, enlaces, emojis, repeticiones y prioridades.
- Chat unificado con logotipos de plataforma, filtros, ventana independiente y Browser Source local protegida para OBS.
- Salida de audio seleccionable; la ventana independiente de chat no duplica la reproducción TTS.
- Persistencia de preferencias; los mensajes y el audio no se guardan como historial en disco.

## Voces disponibles

| Proveedor | Clave | Características |
|---|---|---|
| **Windows — voces modernas** | No | Recomendado. Usa `Windows.Media.SpeechSynthesis` (OneCore) y las voces instaladas en Windows. |
| **Windows SAPI** | No | Compatibilidad con voces SAPI clásicas instaladas. |
| **Azure Speech** | Sí, del usuario | Voces neurales oficiales mediante REST; requiere clave y región de un recurso propio de Azure. Puede tener coste. |
| **OpenAI TTS** | Sí, del usuario | Voces oficiales de OpenAI; requiere una API key propia y puede tener coste. |

Para añadir voces locales, instala primero el paquete de voz o idioma correspondiente en **Windows → Configuración → Hora e idioma → Voz** y reinicia MultiChat. La disponibilidad depende de la edición de Windows y de los paquetes instalados.

Las claves de Azure y OpenAI se cifran con `safeStorage`. Al usar un proveedor en la nube, el texto que se sintetiza se envía a ese proveedor; las voces de Windows se procesan localmente.

## Configurar Kick

Kick exige un webhook HTTPS accesible desde Internet; `localhost` no es suficiente.

1. Crea una aplicación en [Kick Developer](https://kick.com/settings/developer), activa 2FA y habilita sus webhooks.
2. En MultiChat, abre **Plataformas** y pulsa **Crear conexión HTTPS**. La primera vez se descarga `cloudflared` desde su release oficial y se verifica antes de ejecutarlo.
3. La primera publicación DNS puede tardar hasta **3 minutos**; mantén MultiChat abierto y no crees otro túnel durante la comprobación. Cuando el estado sea **Activo**, pulsa **Copiar URL**. La dirección copiada ya incluye la ruta secreta completa.
4. Pega exactamente esa URL en la configuración de webhooks de tu aplicación de Kick.
5. Introduce el canal, **Client ID** y **Client Secret**, y pulsa **Conectar**. El secret solo se necesita la primera vez; después queda cifrado localmente.

El Quick Tunnel no requiere una cuenta de Cloudflare, pero es temporal, cambia de dominio al reiniciarse y no tiene garantía de disponibilidad. Si no supera la comprobación HTTPS, reinténtalo o configura manualmente Cloudflare Tunnel/ngrok siguiendo la [guía completa de Kick](docs/kick-official-setup.md). La app no marcará como lista una URL que no haya llegado realmente al webhook local.

> No se usan endpoints privados, scraping, Pusher ni endpoints no documentados. La entrega del chat requiere credenciales válidas y la configuración del webhook en la cuenta del usuario.

## Configurar TikTok mediante TikFinity

1. Instala y abre [TikFinity Desktop](https://tikfinity.zerody.one/app/), y conecta allí tu TikTok LIVE.
2. Desactiva el TTS de TikFinity si utilizarás la voz de MultiChat.
3. Abre **Plataformas → TikTok mediante TikFinity** y pulsa **Conectar TikFinity**.
4. Cuando llegue un comentario válido, el estado cambiará a **Recibiendo comentarios** y aparecerá en el chat unificado y el overlay.

El puente utiliza `ws://127.0.0.1:21213/`, reconecta automáticamente y se detiene al pulsar **Desconectar**. No necesitas pegar credenciales de TikTok en MultiChat. La disponibilidad depende de TikFinity y su fuente no oficial; revisa la [guía completa, privacidad y limitaciones](docs/tikfinity.md).

## Chat unificado

Abre **Chat unificado** en la barra lateral para ver los mensajes con su logotipo y nombre de plataforma. Puedes filtrar por Kick/TikTok, activar o desactivar el desplazamiento automático y pulsar **Abrir en otra ventana** para colocar el chat en otra pantalla. La segunda ventana solo muestra mensajes: no vuelve a reproducir la voz ni guarda historial en disco.

El overlay de OBS usa los mismos distintivos cuando está activada la opción **Mostrar logo y plataforma**.

## OBS

- **Audio privado:** elige auriculares o altavoces en MultiChat.
- **Audio para el directo:** instala un cable virtual compatible, selecciona su entrada de audio en MultiChat y captura la salida correspondiente en OBS.
- **Browser Source:** copia la URL del panel OBS, usa inicialmente `800 × 450` px y deja desactivado el audio de esa fuente para evitar duplicados.

Consulta la [guía de OBS y prevención de eco](docs/obs.md).

## Desarrollo

Requisitos: Windows 10 1809 o posterior / Windows 11, Node.js 22.12 o posterior (Node.js 24 recomendado y usado en CI) y npm.

```bash
npm ci
npm run dev
```

```bash
npm run typecheck    # TypeScript estricto para main y renderer
npm test             # Pruebas unitarias e integración local
npm run build        # Compilación de producción
npm run dist:dir     # Carpeta desempaquetada de prueba
npm run dist         # Instalador Windows NSIS en release/
```

La prueba externa opcional de Cloudflare se ejecuta de forma explícita y descarga el ejecutable oficial en una carpeta temporal que elimina al terminar:

```powershell
$env:MCVR_LIVE_TUNNEL_TEST='1'
npx vitest run tests/cloudflare-tunnel-live.test.ts
Remove-Item Env:MCVR_LIVE_TUNNEL_TEST
```

## Estructura

```text
src/
├── main/                 # Red, TTS, secretos, túnel y servidores locales
│   └── services/
│       ├── kick/         # Adaptador oficial y webhook de Kick
│       ├── tikfinity/    # Puente local opcional y normalizador TikTok
│       ├── tts/          # OneCore, SAPI, Azure y OpenAI
│       └── tunnel/       # Gestión verificada de cloudflared
├── preload/              # API IPC explícita y tipada
├── renderer/             # Interfaz React y asistente
└── shared/               # Contratos, tipos y schemas de validación
```

Consulta [`docs/architecture.md`](docs/architecture.md) y [`docs/security-and-privacy.md`](docs/security-and-privacy.md) para los detalles técnicos. Las vulnerabilidades se gestionan según [`SECURITY.md`](SECURITY.md) y el proyecto se distribuye bajo la [licencia MIT](LICENSE). Los avisos de las bibliotecas distribuidas están en [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt) y acompañan también al instalador.

## Estado de plataformas

| Plataforma | Estado | Motivo |
|---|---|---|
| Kick | Implementada con API y webhook oficiales | Requiere credenciales y configuración HTTPS del usuario |
| TikTok LIVE | Implementada mediante puente opcional TikFinity | Fuente no oficial; requiere TikFinity Desktop abierto y conectado al LIVE |
| YouTube Live | Preparada, deshabilitada | Requiere una API oficial autorizada para comentarios en directo |
| Twitch | Preparada, deshabilitada | Requiere Helix/EventSub con permisos y credenciales |
