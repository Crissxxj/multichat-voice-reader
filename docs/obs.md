# Integración con OBS Studio

## Opción 1: audio privado

1. En Windows, selecciona Auriculares o Altavoces como salida predeterminada.
2. En MultiChat, panel **Voz**, abre **Dispositivo de salida** y elige el dispositivo físico.
3. Mantén el modo **Privado**.
4. En OBS, deja **Audio de escritorio** desactivado o en un dispositivo que no capture esos altavoces.

El mensaje se escucha, pero no entra en la mezcla del directo.

## Opción 2: audio para el directo

Instala un cable de audio virtual compatible con Windows. Por ejemplo, VB-CABLE de VB-Audio, Voicemeeter o un cable virtual equivalente. Los nombres exactos dependen del producto y de sus drivers.

1. Instala el driver del cable virtual.
2. En MultiChat, panel **Voz**, pulsa **Actualizar** en **Dispositivo de salida** y selecciona la **entrada** del cable virtual (OBS la mostrará como dispositivo de playback).
3. En OBS ve a **Configuración → Audio → Sources → Añadir → Entrada de audio**.
4. Selecciona la **salida** correspondiente del cable virtual.
5. Mantén esa fuente activa en la escena y ajusta su volumen.
6. En la opción avanzada de OBS, configura **Monitoring Device** como el cable virtual o como `None`, según la ruta elegida. Evita un ciclo de monitorización.

En MultiChat puedes usar el modo **Directo** como indicador operativo; la ruta real de audio sigue siendo la que elijó Windows y el dispositivo de salida seleccionado.

## Evitar eco y audio duplicado

Si TikTok entra mediante TikFinity, desactiva el TTS de TikFinity cuando uses el lector de MultiChat. De lo contrario, ambas aplicaciones podrían reproducir el mismo comentario. La ventana independiente y el overlay de MultiChat no reproducen TTS por sí mismos.

Problemas frecuentes:

- **Eco:** el micrófono captura los altavoces. Usa auriculares.
- **Doble audio:** están activos el Audio de escritorio y el cable virtual. Desactiva uno.
- **Micrófono mudo en OBS:** has enviado todo el audio del sistema al cable virtual. Añade el micrófono como fuente separada.
- **El audio sigue saliendo por el dispositivo incorrecto:** reinicia OBS después de cambiar el dispositivo predeterminado de Windows.

Checklist:

1. Escucha con auriculares.
2. Captura únicamente la entrada del cable virtual como audio del chat.
3. Añade el micrófono como otra entrada.
4. Desactiva el audio del juego, navegador o escritorio si contienen el mismo audio.
5. Mantén **Audio de escritorio** desactivado durante la prueba.
6. Ajusta el bus de voz en el mezclador de OBS.

## Browser Source

En el panel **OBS** de MultiChat:

1. Copia la URL de Browser Source.
2. En OBS: **Fuentes → Añadir → Navegador**.
3. Pega la URL.
4. Usa una anchura de `600` y altura de `320` px, o la proporción del diseño.
5. Marca **Controlar el audio desde OBS** únicamente si quieres que OBS reproduzca también ese audio; normalmente se deja desactivado.
6. Ajusta tamaño, fuente, colores, opacidad y número de mensajes desde MultiChat. Activa **Mostrar logo y plataforma** para identificar cada mensaje con los distintivos de Kick/TikTok.

La URL contiene un token aleatorio. Si la compartes por error, usa **Rotar token**; la URL antigua dejará de funcionar.

El overlay no reproduce TTS por sí mismo. Solo muestra mensajes y no guarda historial en disco.

## Fuentes oficiales

- [OBS Application Audio Capture Guide](https://obsproject.com/kb/application-audio-capture-guide)
- [Documentación de OBS Studio](https://obsproject.com/kb)
