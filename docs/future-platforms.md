# Preparación para futuras plataformas

El núcleo no requiere cambios en TTS, filtros o cola. Salvo el puente local explícitamente opcional de TikFinity descrito abajo, cada plataforma debe implementar un adaptador que:

1. Obtenga eventos mediante un método oficialmente documentado.
2. Respete OAuth, permisos, revisión y condiciones de la plataforma o del proveedor de puente aplicable.
3. Normalice a `NormalizedMessage`.
4. Emita estados de conexión y errores sanitizados.

## TikTok LIVE

El acceso oficial público no ofrece actualmente lectura de comentarios en directo. Revisión del 25 de noviembre de 2026:

- [Scopes Reference](https://developers.tiktok.com/docs/en/tiktok-api-scopes): los scopes LIVE publicados son `smb.creator_data.read` (estadísticas) y `smb.partner_event.write` (reporte de eventos de partners), no lectura del chat.
- [Webhook Events](https://developers.tiktok.com/docs/en/webhooks-events): los eventos documentados son autorización, publicación y portabilidad, no comentarios LIVE.
- [Products](https://developers.tiktok.com/products/): el catálogo público no incluye una API de chat LIVE.

Como alternativa opcional autorizada por el usuario, MultiChat incluye un adaptador para el **WebSocket local documentado por TikFinity Desktop** (`ws://127.0.0.1:21213/`). La interfaz lo identifica como fuente no oficial y solo procesa eventos `chat`. MultiChat no incorpora TikTok-Live-Connector, no accede a Webcast y no realiza scraping; TikFinity debe instalarse, mantenerse abierto y estar conectado al LIVE. Consulta [la guía y los límites del puente](tikfinity.md).

Si TikTok concede acceso partner oficial adicional, podrá implementarse otro adaptador contra esa documentación y los permisos aprobados. El puente TikFinity no se presenta como sustituto de una API oficial ni como una conexión garantizada.

## YouTube Live

YouTube Data API provides `liveChatMessages` para canales autenticados con permisos de lectura, pero debe confirmarse la elegibilidad exacta de la cuenta y la estrategia de acceso antes de habilitarlo. Un adaptador futuro usaría `liveChatMessages` o el mecanismo oficial de streaming de Live Streaming API, nunca polling HTML.

## Twitch

Twitch dispone de EventSub y Helix. La lectura del chat requiere un token de aplicación y una condición de autorización adecuada; también debe respetarse la política de almacenamiento y las restricciones aplicables a los mensajes. El adaptador futuro elegirá la variante oficial que aplique al caso de uso y normalizará nombres, IDs, badges y mensajes.

En las plataformas todavía no implementadas, la UI mostrará una limitación o un estado `unavailable`; no habrá conexiones simuladas.
