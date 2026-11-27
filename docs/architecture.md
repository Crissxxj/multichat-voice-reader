# Arquitectura

## Principios

1. **El motor TTS no conoce las plataformas.** Recibe mensajes normalizados y texto ya filtrado.
2. **Cada plataforma es un adaptador.** Kick se implementa en `src/main/services/kick/` y el puente opcional TikTok/TikFinity en `src/main/services/tikfinity/`. El contrato `PlatformConnector` permite añadir YouTube o Twitch sin modificar el pipeline central.
3. **El proceso principal es la autoridad.** Red, firmas, secretos, TTS y el servidor local viven fuera del renderer.
4. **Los mensajes son efímeros.** Solo se conserva un máximo de 200 mensajes en RAM para la interfaz y la Browser Source.
5. **El contenido externo no es código.** React y la Browser Source usan nodos de texto; nunca interpretan HTML del chat.

## Flujo

```text
Kick Webhook HTTPS
        │  POST firmado
        ▼
Cloudflare Tunnel / túnel HTTPS del usuario
        │  sonda GET de disponibilidad + POST de eventos
        ▼
KickWebhookServer (127.0.0.1:43190)
        │  verificación RSA + freshness + idempotencia
        ▼
KickConnector ───────────────┐
                             │ normalización
TikFinity Desktop            │
        │ JSON local         │
        ▼                    │
TikFinityConnector ──────────┘
        │  127.0.0.1:21213, validación y solo eventos chat
        ▼
MessagePipeline
        ├── mensajes recientes (RAM)
        ├── deduplicación por ID
        ├── filtros y texto seguro
        ├── detección de repeticiones
        └── prioridad
                │
                ▼
          TtsManager ───────► TtsProvider
                │                 ├── Windows OneCore → WAV
                │                 ├── Windows SAPI → WAV
                │                 ├── Azure Speech → WAV
                │                 └── OpenAI TTS → MP3
                ▼
          Electron IPC → Renderer
                            └── HTMLAudioElement.setSinkId()
                                  ├── salida privada
                                  └── cable virtual → OBS

OverlayServer (127.0.0.1:43191)
        └── Browser Source protegida por token
```

## Contrato de mensaje normalizado

```ts
interface NormalizedMessage {
  id: string
  platform: 'kick' | 'tiktok' | 'youtube' | 'twitch'
  userId: string | null
  username: string
  message: string
  timestamp: string
  messageType: 'chat' | 'reply' | 'special'
  badges: string[]
  replyTo?: { userId: string | null; username: string; message: string }
}
```

`messageType` permite a la interfaz diferenciar respuestas y mensajes con badge. La información completa del badge se conserva en `badges`.

## Cola TTS

La cola está en el proceso principal y tiene un límite de 500 trabajos. Las transiciones son:

```text
queued → speaking → played
                  ↘ skipped
                  ↘ error
```

- Un usuario prioritario se inserta antes del primer trabajo normal, pero después de otros prioritarios.
- Pausar detiene el avance; el renderer pausa también el audio actual.
- Silenciar no elimina mensajes: reduce el volumen del elemento de audio a cero.
- Omitir finaliza el trabajo actual y continúa con el siguiente.
- Cada trabajo tiene un ID; la confirmación de reproducción evita ejecuciones duplicadas.

## Chat unificado y ventanas

La vista **Chat unificado** consume los mismos `NormalizedMessage` del pipeline. Un identificador `platform` y un distintivo visual permiten reconocer Kick/TikTok sin cambiar el motor TTS. El proceso principal puede crear una segunda `BrowserWindow` con `?view=chat`; ambas ventanas están registradas para IPC y eventos, mantienen sandbox/contextIsolation y solo la principal se suscribe a los trabajos de audio. La Browser Source de OBS consulta el mismo historial efímero y crea los logotipos SVG mediante DOM seguro, sin HTML del chat ni recursos externos.

## Persistencia

- `settings.json`: preferencias no secretas.
- `credentials.enc.json`: blobs cifrados por `safeStorage`, con escritura atómica.
- No hay base de datos de mensajes ni archivos de audio persistentes.

SQLite no es necesario para la primera versión: mantener el historial fuera de disco mejora la privacidad y reduce la dependencia nativa de instalación. El pipeline puede migrarse a un repositorio SQLite en el futuro sin cambiar el contrato de mensajes.

## IPC

El preload expone una API cerrada y tipada. No existe un canal genérico `invoke(channel, ...)`. El proceso principal comprueba que el emisor sea una ventana conocida, que la URL del frame corresponda exactamente al renderer local autorizado y que los payloads superen la validación de Zod. `src/main/renderer-security.ts` centraliza las comprobaciones de origen y de recursos de red.

## Servidores

Se utilizan dos listeners para separar confianza y superficie de ataque:

- `43190`: webhook de Kick, con ruta aleatoria y firma.
- `43191`: Browser Source y estado del overlay, con token aleatorio.

Ambos hacen bind explícito a `127.0.0.1`.
