# Tipografías

| Archivo | Familia | Uso | Pesos |
| --- | --- | --- | --- |
| `inter-latin.woff2` | Inter (variable) | Texto | 100–900 |
| `space-grotesk-latin.woff2` | Space Grotesk (variable) | Títulos | 300–700 |
| `jetbrains-mono-latin.woff2` | JetBrains Mono (variable) | Números y código | 100–800 |

- Subconjunto **latino**: cubre todo el español (á, é, í, ó, ú, ü, ñ, ¿, ¡).
- Origen: paquetes `@fontsource-variable/*` de npm.
- Licencia: SIL Open Font License 1.1 (`OFL-*.txt`).

Las declara `src/css/fonts.css` con `font-display: swap`; las familias se asignan en `--font-sans`, `--font-display` y `--font-mono` (`src/css/variables.css`); `index.html` precarga Inter.

**Para cambiar una fuente:**
1. Copia aquí su `.woff2`.
2. Ajusta el `@font-face` correspondiente en `fonts.css` (familia, `font-weight` y `unicode-range`).
3. Cambia el token en `variables.css`.
4. Si es la fuente del texto, cambia también la precarga en `index.html`.
