# Configuración oficial de Kick

## Fuente de verdad

La implementación usa únicamente la documentación pública de Kick:

- [Kick Dev — Welcome](https://docs.kick.com)
- [App Setup](https://docs.kick.com/getting-started/kick-apps-setup.md)
- [OAuth 2.1](https://docs.kick.com/getting-started/generating-tokens-oauth2-flow.md)
- [Scopes](https://docs.kick.com/getting-started/scopes.md)
- [Subscribe to Events](https://docs.kick.com/events/subscribe-to-events.md)
- [Webhook security](https://docs.kick.com/events/webhook-security.md)
- [Webhook payloads](https://docs.kick.com/events/event-types.md)

La API oficial permite obtener un App Access Token mediante Client Credentials, suscribirse a `chat.message.sent` v1 para un `broadcaster_user_id` y recibir los eventos en un webhook público. Cada entrega se comprueba con la clave pública oficial de `GET https://api.kick.com/public/v1/public-key`.

No se usa ninguna API privada, scraping, WebSocket Pusher ni endpoint no documentado.

## 1. Crear la aplicación de Kick

Requisitos: una cuenta con 2FA y acceso a [Kick Developer](https://kick.com/settings/developer).

1. Crea una aplicación en el apartado Developer. El nombre no debe contener espacios ni caracteres especiales; por ejemplo, `MultiChatVoiceReader`.
2. En **Redirect URL**, introduce el origen HTTPS del túnel, por ejemplo `https://<dominio-temporal>.trycloudflare.com`, sin añadir `/webhooks/kick`. Es un campo obligatorio del panel, pero no se utiliza en el flujo Client Credentials de esta versión.
3. En **Scopes solicitados**, marca **Suscríbete a los eventos** (`events:subscribe`). No son necesarios permisos de correo, moderación, anuncios o escritura en el chat para leer mensajes mediante webhooks.
4. Activa **Enable Webhooks** y pega la URL pública completa que copiaste en MultiChat.
5. Tras crear la aplicación, guarda el **Client ID** y **Client Secret** en un gestor de contraseñas. MultiChat cifrará el secret con `safeStorage` cuando conectes.

## 2. Crear la conexión HTTPS

MultiChat escucha el webhook únicamente en `http://127.0.0.1:43190`. Kick no puede entregar eventos a `localhost`, por lo que hace falta un túnel HTTPS.

### Opción recomendada: túnel integrado

1. Abre **Plataformas** en MultiChat (esta misma sección aparece en el asistente inicial).
2. Pulsa **Crear conexión HTTPS**.
3. Espera a que el estado cambie a **Activo**. La primera vez se descarga `cloudflared` para Windows x64 desde la release oficial fijada por la aplicación; se comprueban tamaño y SHA-256 antes de ejecutarlo.
4. MultiChat genera la URL, conserva la ruta secreta y realiza peticiones HTTPS hasta confirmar que llegan al webhook local. Si esta comprobación falla, el proceso se cierra y el estado queda en **Necesita atención**.
5. Pulsa **Copiar URL**. El portapapeles recibe la URL completa:

```text
https://<dominio-temporal>.trycloudflare.com/webhooks/kick/<ruta-aleatoria>
```

No añadas otra ruta ni texto al pegarla. Mantén MultiChat y el túnel abiertos durante el directo.

**Limitaciones de Quick Tunnel:** no requiere una cuenta de Cloudflare, pero el dominio es temporal, cambia al crear otro túnel y Cloudflare no garantiza su disponibilidad. Puede haber retrasos de DNS o que el servicio no publique el subdominio. Si aparece un error, espera un momento y reintenta; para una emisión importante, utiliza un túnel nominal propio o la alternativa manual siguiente.

### Alternativa: túnel manual

Con MultiChat abierto, ejecuta uno de estos comandos en otra terminal:

```powershell
cloudflared tunnel --no-autoupdate --url http://127.0.0.1:43190
```

```powershell
ngrok http 43190
```

Copia el origen HTTPS que muestre la herramienta y añade la **ruta webhook local completa** visible en **Plataformas**. Por ejemplo:

```text
https://<dominio-del-tunel>/webhooks/kick/<ruta-aleatoria>
```

El túnel debe reenviar la ruta y el cuerpo sin modificarlos y permanecer abierto mientras se usa el lector. No expongas el puerto 43190 directamente en el router o firewall.

## 3. Pegar la URL en Kick

En el panel **Webhooks** de la aplicación de Kick, introduce la URL pública completa, incluida la ruta aleatoria. No uses solamente el dominio ni únicamente `/webhooks/kick`.

Si el túnel cambia de dominio, actualiza la URL en Kick y vuelve a conectar en MultiChat para comprobar/restaurar la suscripción.

## 4. Conectar en MultiChat

En **Plataformas → Kick**:

1. **Canal:** slug sin `https://kick.com/`, por ejemplo `mi_canal`.
2. **Client ID:** valor de la aplicación.
3. **Client Secret:** solo es necesario introducirlo la primera vez; queda cifrado localmente y no vuelve al renderer.
4. Pulsa **Conectar**.

La aplicación:

1. Solicita un App Access Token a `https://id.kick.com/oauth/token`.
2. Resuelve el slug con `GET /public/v1/channels`.
3. Busca una suscripción `chat.message.sent` v1 para el canal.
4. Si no existe, crea `POST /public/v1/events/subscriptions` con `method: "webhook"`.
5. Verifica cada webhook con la firma RSA oficial.

## Diagnóstico

### El túnel no llega a «Activo»

- Reintenta: Quick Tunnel puede sufrir fallos temporales o retrasos en la publicación DNS. MultiChat mantiene el túnel y reintenta la comprobación durante un máximo de tres minutos; si Windows conserva un `ENOTFOUND`/`EAI_AGAIN`, intenta resolver el subdominio mediante Cloudflare DNS sin desactivar la validación HTTPS.
- Comprueba que el equipo puede resolver dominios `trycloudflare.com` y acceder a HTTPS.
- Revisa que el firewall permita `cloudflared`; no abras puertos entrantes para MultiChat.
- Usa la alternativa manual o un túnel nominal propio si el servicio temporal sigue sin responder.
- La app no considera suficiente que aparezca una URL: exige una respuesta de la sonda del webhook local antes de habilitar el estado activo.

### No llegan mensajes

- Comprueba que el túnel siga activo y que dominio y ruta coincidan exactamente con Kick.
- Si cambió la URL, actualiza Kick y reconecta MultiChat.
- Revisa la configuración de webhooks, los permisos de la aplicación y el slug del canal.
- Revisa el firewall solo para el proceso del túnel; nunca expongas el puerto 43190 directamente.

### Error de autenticación

- Comprueba Client ID y Client Secret, y que la aplicación no esté suspendida.
- Si cambiaste el secret en Kick, vuelve a introducirlo en MultiChat.
- El secret nunca se devuelve al renderer ni se escribe en texto plano.

### Firma rechazada

- No alteres el cuerpo de la petición en el túnel.
- Kick firma los bytes exactos `messageId.timestamp.rawBody`.
- MultiChat almacena en caché la clave pública y la vuelve a obtener una vez si detecta una rotación.

## Límites oficiales relevantes

- Kick documenta un límite de 1.000 suscripciones `chat.message.sent` para apps no verificadas y 10.000 para el límite general de apps verificadas.
- Si un webhook falla continuamente durante más de un día, Kick puede cancelar la suscripción. MultiChat la verifica cada 60 segundos y la restaura cuando vuelve a conectar.
