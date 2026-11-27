# Política de seguridad

## Versiones mantenidas

Se publican correcciones para la versión estable más reciente. Las versiones anteriores deben actualizarse antes de informar de un problema que ya pueda estar resuelto.

## Informar de una vulnerabilidad

Usa la opción **Report a vulnerability** del repositorio en GitHub para crear un informe privado. No abras una incidencia pública con credenciales, tokens de overlay, rutas secretas de webhooks, cookies o datos personales.

Incluye:

- Versión de MultiChat y de Windows.
- Componente afectado y pasos para reproducir el problema.
- Impacto esperado y registros sanitizados, sin secretos ni contenido privado del chat.

Si una credencial se ha publicado por accidente, rótala o revócala primero en Kick, Azure, OpenAI o el proveedor correspondiente. Eliminarla del último commit no la revoca.

## Modelo de seguridad

- Los secretos se cifran localmente con `electron.safeStorage`; nunca deben incluirse en el repositorio.
- Electron usa `contextIsolation`, `sandbox`, CSP y una API IPC cerrada con validación de entradas.
- Los webhooks de Kick exigen firma RSA, antigüedad válida y coincidencia de suscripción, versión y canal. El overlay requiere un token aleatorio.
- Las builds empaquetadas ignoran `ELECTRON_RENDERER_URL` y solo autorizan el renderer local incluido en el paquete.
- Las descargas de `cloudflared` comprueban tamaño y SHA-256 antes de ejecutarse.
- El puente opcional TikFinity es una fuente local no oficial y no ofrece la misma autenticidad que una API firmada.

## Firmas y advertencias de Windows

Una descarga sin firma Authenticode puede activar SmartScreen incluso cuando el código sea legítimo. No se deben desactivar antivirus ni crear exclusiones como método de distribución. Las releases incluyen SHA-256 para verificar integridad; la firma de código y la reputación del editor son medidas independientes y recomendadas para distribución pública.
