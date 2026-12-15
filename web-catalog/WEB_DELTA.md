# WEB_DELTA — Cambios para la web

## Protocolo de actualización para futuras sesiones de IA
Seguir estos pasos tras cualquier cambio en addons:
1. Modificar el addon en `behavior_packs/` o `resource_packs/`.
2. Ejecutar `node scripts/export-web-catalog.mjs`.
3. Actualizar la ficha `web-catalog/addons/<slug>.md`, el `summary` si cambió, `web-catalog/changelog.md` y anotar el delta en `web-catalog/WEB_DELTA.md`.
4. Hacer `git push origin master`: GitHub Actions dispara Cloudflare Pages automáticamente.

Instrucciones: añade un bloque al inicio por cada release. Máximo 10 líneas por bloque (ideal 3–4). Sin prosa adicional.

## Plantilla de release
```md
## vX.Y.Z — YYYY-MM-DD
- **Entró:** addons, ítems, mecánicas o docs nuevos.
- **Cambió:** versiones, categorías, resúmenes o rutas modificadas.
- **Eliminó:** addons, ítems, mecánicas o docs retirados.
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/catalog.json` + docs de `web-catalog/addons/` tocados.
```

## 1.20.0 — 2026-12-15
- **Entró:** catálogo `web-catalog/catalog.json` (31 BP + 3 RP + rutas `docs.installation` y `docs.changelog`), 31 fichas en `web-catalog/addons/`, guía global `web-catalog/installation.md` e historial `web-catalog/changelog.md`.
- **Cambió:** 31 `summary` manuales actualizados y 31/31 `detailDoc` sincronizados como línea base para futuras actualizaciones (sin pendientes).
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs`; publicar `web-catalog/catalog.json`, `addons/`, `installation.md` y `changelog.md` para `/instalacion` y `/changelog`.
