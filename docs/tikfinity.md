# TikTok mediante TikFinity Desktop

MultiChat puede recibir comentarios de TikTok LIVE mediante el **WebSocket local que TikFinity Desktop documenta públicamente**. Esta integración es opcional y está identificada en la interfaz como **fuente no oficial**.

> TikFinity es un producto independiente y declara no estar afiliado a TikTok. MultiChat no incluye TikFinity, TikTok-Live-Connector ni Euler Stream, no implementa Webcast y no contacta directamente con TikTok para esta función.

## Requisitos

1. Instala [TikFinity Desktop](https://tikfinity.zerody.one/app/) desde su web oficial.
2. Abre TikFinity y configura tu canal siguiendo sus instrucciones.
3. Inicia tu TikTok LIVE y comprueba que TikFinity esté recibiendo sus eventos.
4. Si utilizarás la voz de MultiChat, desactiva el TTS de TikFinity para evitar reproducción duplicada.
5. En MultiChat abre **Plataformas → TikTok mediante TikFinity** y pulsa **Conectar TikFinity**.

No necesitas crear una aplicación en TikTok Developers para este puente ni copiar contraseñas, Client Secrets o cookies en MultiChat.

## Funcionamiento

```text
TikTok LIVE → TikFinity Desktop → ws://127.0.0.1:21213/
                                      │
                                      ▼
                             TikFinityConnector
                                      │ validación y normalización
                                      ▼
                    chat unificado + filtros + TTS + OBS
```

- El endpoint público documentado por TikFinity es `ws://localhost:21213/`.
- MultiChat usa exclusivamente la variante loopback `ws://127.0.0.1:21213/`; no permite sustituirla por una URL remota desde IPC o la interfaz.
- Solo se procesa el evento `chat`. `gift`, `follow`, `share`, `like`, `roomUser`, `subscribe` y cualquier otro evento se ignoran.
- Se admiten los formatos de chat actual (`content`, `user`, `common`), anterior (`comment`, campos planos) y el ejemplo híbrido del README (`comment` con `user` anidado) descritos en la documentación de TikTok-Live-Connector enlazada por TikFinity.
- Los mensajes necesitan texto y `msgId`; el pipeline vuelve a deduplicar ese identificador.
- Se admiten tanto las preferencias y filtros existentes como la ventana independiente y los logotipos del overlay.

## Estados

- **Conectando:** se está negociando el WebSocket local.
- **Conectado / Puente local conectado:** TikFinity respondió en el puerto local. Esto no demuestra por sí solo que siga conectado al LIVE; comprueba también su propia interfaz.
- **Recibiendo comentarios:** llegó al menos un evento de chat válido y se actualizó la hora del último mensaje.
- **Error / Reintento automático:** el puente se cerró o no está disponible. MultiChat reintenta con espera progresiva de hasta 15 segundos.
- **Desconectado:** no hay conexión ni reintentos pendientes.

Pulsa **Desconectar** para detener inmediatamente el socket y todos los reintentos. Al cerrar MultiChat también se detiene el conector.

## Privacidad y límites

- MultiChat limita los eventos locales a 64 KiB, valida su estructura con Zod y descarta JSON malformado o campos fuera de contrato.
- Los nombres y comentarios se tratan como texto, nunca como HTML o código.
- No se almacenan mensajes en disco ni se registran sus contenidos en los logs.
- Un programa local que controle el puerto `21213` podría enviar eventos al conector. La validación limita su formato, pero el puente no proporciona autenticidad equivalente a un webhook oficial firmado.
- La disponibilidad depende de TikFinity y de su propia fuente no oficial. TikTok puede cambiar algo que interrumpa esa fuente sin previo aviso.
- MultiChat no controla las cuentas, planes, límites o condiciones de TikFinity. Revisa su web y su política antes de instalarlo.

## Referencias públicas

- [TikFinity Desktop](https://tikfinity.zerody.one/app/)
- [TikFinity Event API](https://tikfinity.zerody.one/tiktok/dapi): endpoint, sobre `{ event, data }` y ejemplo JavaScript.
- [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector): proyecto no oficial enlazado por TikFinity para describir los payloads.
- [Referencia de eventos chat](https://ttlc.docs.isaackogan.com/events/chat-and-audience/#chat) y [migración de payloads](https://ttlc.docs.isaackogan.com/getting-started/migration/).
