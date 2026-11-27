# Seguridad y privacidad

## Credenciales

- Client Secret de Kick, clave de Azure Speech y API key de OpenAI se cifran mediante `electron.safeStorage`.
- El archivo cifrado se escribe atómicamente y solo en la carpeta de datos de la aplicación.
- Si `safeStorage` no está disponible, la aplicación falla en cerrado en lugar de guardar secretos en texto plano.
- Los secretos no se incluyen en snapshots, logs ni mensajes IPC de respuesta.
- La URL de Browser Source contiene un token de acceso, pero no una credencial de plataforma.

## Webhook

- Solo acepta eventos `POST` en una ruta aleatoria. Un `GET` en esa misma ruta devuelve únicamente una sonda `204` sin datos; las demás rutas devuelven `404`.
- Lee como máximo 1 MiB por request.
- Verifica la firma `RSA-SHA256` sobre los bytes exactos.
- Obtiene la clave desde el endpoint público oficial, con caché y recuperación ante rotación.
- Rechaza timestamps con más de 15 minutos de diferencia.
- Deduplica el `Kick-Event-Message-Id` para impedir doble entrega.
- Después de verificar la firma, exige que el ID de suscripción coincida con la suscripción activa, que la versión sea `1` y que `broadcaster.user_id` sea el canal configurado. Los eventos sin canal o de otra suscripción se descartan.

## Servidor local

- Webhook: `127.0.0.1:43190`.
- Overlay/API: `127.0.0.1:43191`.
- No se habilita CORS.
- Solo las ventanas locales registradas por el proceso principal pueden usar IPC; se valida la URL exacta del frame además de la identidad de la ventana. La ventana independiente de chat mantiene `contextIsolation`, `sandbox`, sin Node y sin navegación externa.
- Las peticiones del renderer se limitan a recursos locales y, solo durante el desarrollo, al origen HTTP/WebSocket exacto configurado en `localhost`; un dominio que simplemente empiece por `localhost` no es válido.
- Solo la ventana local puede usar el permiso `speaker-selection`; no se concede acceso a micrófono ni cámara. La ventana de chat no se suscribe a trabajos de audio, para evitar reproducción duplicada.
- La Browser Source requiere token.
- La página usa CSP con nonce y renderiza texto con `textContent`.

## Puente TikFinity

- La conexión es opcional, se inicia por una acción del usuario y queda limitada en el código a `ws://127.0.0.1:21213/`.
- MultiChat no recibe ni almacena contraseñas, cookies o Client Secrets de TikTok para este puente.
- Solo se acepta JSON de texto de hasta 64 KiB y únicamente se normaliza el evento `chat`; el resto se ignora.
- El puerto local no ofrece autenticación de plataforma. Otro proceso local que controle ese puerto podría enviar mensajes con el formato admitido. La validación estructural, el límite de tamaño y el renderizado como texto reducen el riesgo, pero no equivalen a una firma oficial.
- La reconexión se detiene al desconectar manualmente o cerrar la aplicación.

## Datos del chat

- Los mensajes no se guardan en SQLite, JSON ni logs.
- Solo se mantienen hasta 200 elementos en RAM.
- El audio temporal se elimina inmediatamente después de sintetizarlo.
- Los nombres y mensajes enviados al proceso principal no se incluyen en registros de error.

## Limitaciones conocidas

- `safeStorage` utiliza el contexto del usuario de Windows. No protege frente a malware ejecutándose con ese mismo usuario.
- El Quick Tunnel integrado descarga una versión fijada de `cloudflared` y valida tamaño y SHA-256 antes de ejecutarla. El dominio temporal no tiene garantía de disponibilidad y no debe tratarse como infraestructura permanente.
- Si Windows conserva un `ENOTFOUND`/`EAI_AGAIN` durante la comprobación inicial, la petición de disponibilidad puede resolver el subdominio mediante Cloudflare DNS (`1.1.1.1` y `1.0.0.1`). La conexión sigue usando HTTPS con SNI y validación de certificado; no se desactiva TLS ni se acepta el túnel sin la respuesta de disponibilidad propia del servidor local.
- Un túnel HTTPS manual es operado por el usuario. Debe autenticarse cuando el servicio lo permita y limitarse al webhook.
- Al seleccionar Azure Speech u OpenAI, el texto de síntesis se envía al proveedor correspondiente; Windows OneCore y SAPI se ejecutan localmente.
- Una aplicación instalada sin firma Authenticode puede activar advertencias de Windows SmartScreen.
- La versión 0.1.0 todavía no incorpora actualización automática firmada ni SBOM.
- Al preparar v0.1.0, `npm audit --omit=dev` no reporta vulnerabilidades. El análisis completo registra 6 hallazgos moderados de `minimatch`, introducidos transitivamente por `electron-builder`; afectan a la herramienta de compilación y la corrección forzada propuesta degradaría el builder. No forman parte del runtime del instalador. El CI ejecuta además `npm audit --audit-level=high` para bloquear hallazgos altos o críticos en todo el árbol.
