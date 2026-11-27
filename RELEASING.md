# Publicar una versión de Windows

## 1. Validar el código

Usa Windows x64 y Node.js 24. El historial no debe contener `release/`, `out/`, `node_modules/`, perfiles de prueba, archivos `.env`, `settings.json` ni `credentials.enc.json`.

```powershell
npm ci
npm run typecheck
npm test
npm audit --omit=dev
npm audit --audit-level=high
npm audit signatures
npm run dist
```

La prueba externa de Cloudflare es opcional, crea un túnel real y debe ejecutarse de forma explícita; no forma parte del CI automático.

## 2. Firmar el ejecutable y el instalador

Para distribución pública se recomienda un certificado Authenticode emitido a nombre del editor. `electron-builder` puede utilizar las variables `CSC_LINK` y `CSC_KEY_PASSWORD`; deben proporcionarse mediante un almacén secreto, nunca escribirse en el repositorio ni en la documentación.

```powershell
npm run dist
Get-AuthenticodeSignature ".\release\MultiChat-Voice-Reader-0.1.0-Setup.exe"
```

El resultado debe ser `Valid` antes de afirmar que la release está firmada. Sin certificado, publica la limitación de forma visible y no prometas que SmartScreen o antivirus dejarán de mostrar advertencias.

## 3. Generar y comprobar el checksum

```powershell
$installer = ".\release\MultiChat-Voice-Reader-0.1.0-Setup.exe"
$hash = (Get-FileHash -Algorithm SHA256 $installer).Hash.ToLowerInvariant()
"$hash *MultiChat-Voice-Reader-0.1.0-Setup.exe" | Set-Content -Encoding ascii ".\release\SHA256SUMS.txt"
Get-Content ".\release\SHA256SUMS.txt"
```

Publica el instalador y `SHA256SUMS.txt` en la misma GitHub Release. El checksum permite detectar cambios, pero no sustituye una firma de editor.

## 4. Revisar antes de publicar

- La versión de `package.json`, el tag y el nombre del instalador coinciden.
- El CI de `main` está en verde y no hay secretos en el diff.
- El instalador procede de una copia limpia de esa misma revisión del código, creada con `git archive` o `git checkout-index`.
- `LICENSE.txt` y `THIRD_PARTY_NOTICES.txt` están presentes en `resources/` dentro del paquete desempaquetado.
- Las notas indican claramente si el binario está firmado o no.
- No se han desactivado defensas de Windows ni añadido exclusiones antivirus.
- Los archivos `release/`, perfiles y credenciales permanecen fuera de Git.

Después de publicar, descarga el asset desde GitHub y vuelve a comparar su SHA-256 con `SHA256SUMS.txt`.
