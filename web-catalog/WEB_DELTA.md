# WEB_DELTA — Cambios para la web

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
- **Entró:** catálogo inicial `web-catalog/catalog.json` (31 BP + 3 RP), plantilla `addons/_TEMPLATE.md` y flujo `WEB_DELTA.md`.
- **Cambió:** — (primera generación de la Fuente Única de Verdad).
- **Eliminó:** —
- **Acción web:** consumir `catalog.json`; pendiente redactar los `detailDoc` de cada addon en Fase 2.
