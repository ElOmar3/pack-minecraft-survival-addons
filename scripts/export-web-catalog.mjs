#!/usr/bin/env node
/**
 * export-web-catalog.mjs
 * ---------------------------------------------------------------------------
 * Fuente Única de Verdad para la web (Fase 1) — Node.js puro, ESM, sin
 * dependencias externas de npm.
 *
 * Escanea todos los manifest.json de behavior_packs/ y resource_packs/,
 * empareja Behavior Packs con Resource Packs (por nombre de carpeta o por
 * referencia explícita en la documentación del repositorio), detecta
 * dependencias entre addons (referencias directas, UUIDs y contratos
 * scriptevent) y genera web-catalog/catalog.json.
 *
 * Si web-catalog/catalog.json ya existe, conserva los campos editados a mano
 * (category, status, summary, name personalizado y campos extra) y solo
 * actualiza los campos derivados de los manifests: version, packs, uuids,
 * dependencies, minEngineVersion, sourcePaths, rawName, detailDoc y slug.
 * Los addons eliminados se retiran del catálogo y los nuevos se agregan.
 *
 * Uso:
 *   node scripts/export-web-catalog.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const OUTPUT_DIR = path.join(ROOT, "web-catalog");
const CATALOG_PATH = path.join(OUTPUT_DIR, "catalog.json");
const MANIFEST_ADDONS_PATH = path.join(ROOT, "manifest_addons.json");

const SCHEMA_VERSION = "1.0.0";
const PROJECT_NAME = "FCX Bedrock Addons";
const REPO_URL = "https://github.com/ElOmar3/pack-minecraft-survival-addons";
const WEBSITE_URL = "https://fcx-bedrock-addons.pages.dev/";
const GLOBAL_DOCS = {
  installation: "web-catalog/installation.md",
  changelog: "web-catalog/changelog.md",
};
const LICENSE_INFO = {
  spdx: "LicenseRef-FCX-ARR",
  name: "All Rights Reserved (Source-Available)",
  summary:
    "Uso gratuito en mundos y servidores con código visible. Prohibida la redistribución, venta o monetización de enlaces sin permiso.",
  url: "https://github.com/ElOmar3/pack-minecraft-survival-addons/blob/master/LICENSE",
};
const CATEGORIES = [
  "Supervivencia",
  "Economía",
  "RPG",
  "Combate",
  "Seguridad",
  "Utilidades",
  "Mundo",
];

/**
 * Asignación curada inicial basada en los dominios de README.md, AGENTS.md y
 * GUIA_DETALLADA_ADDONS.md. Solo se usa al crear un addon por primera vez o
 * cuando el catálogo existente no trae `category`; después manda la edición
 * manual guardada en web-catalog/catalog.json.
 */
const CURATED_CATEGORY_BY_SLUG = new Map([
  ["core-commands", "Utilidades"],
  ["currency", "Economía"],
  ["warps", "Mundo"],
  ["shop", "Economía"],
  ["ranks", "RPG"],
  ["quests", "RPG"],
  ["rewards", "RPG"],
  ["camera-follower", "Utilidades"],
  ["casino", "Economía"],
  ["auction-house", "Economía"],
  ["crates", "RPG"],
  ["horde-event", "Combate"],
  ["lag-cleaner", "Utilidades"],
  ["mining-fever", "Mundo"],
  ["trade", "Economía"],
  ["home-spawn", "Supervivencia"],
  ["clans", "RPG"],
  ["protection", "Seguridad"],
  ["jobs", "RPG"],
  ["blood-moon", "Combate"],
  ["newbie", "Supervivencia"],
  ["anticheat", "Seguridad"],
  ["antidupe", "Seguridad"],
  ["fcx-limited-admin", "Seguridad"],
  ["block-audit", "Seguridad"],
  ["server-boosters", "Utilidades"],
  ["christmas-event", "Mundo"],
  ["pyro-combat", "Combate"],
  ["survival-utility", "Supervivencia"],
  ["survival-world", "Mundo"],
  ["survival-rpg", "RPG"],
  ["java-combat", "Combate"],
  ["quick-craft", "Utilidades"],
  ["rgb-xp-bar", "Utilidades"],
]);

/** Reglas de respaldo para addons nuevos que no estén en el mapa curado. */
const CATEGORY_FALLBACK_RULES = [
  [
    "Seguridad",
    /\b(anticheat|anti-cheat|antidupe|anti-dupe|anti-duplicaci[oó]n|protecci[oó]n|proteger|safezone|administraci[oó]n|moderaci[oó]n|auditor[ií]a|auditor|seguridad)\b/i,
  ],
  [
    "Combate",
    /\b(pirotecnia|explosiv[oa]s?|combate|horda|invasi[oó]n|invasiones|luna de sangre|pvp|jefes?)\b/i,
  ],
  [
    "RPG",
    /\b(misi[oó]n|misiones|quest|trabajos?|empleos?|profesi[oó]n|profesiones|rangos?|t[ií]tulos?|recompensas?|kits?|racha|clanes?|bot[ií]n|botines|cajas?|llaves?|encantamientos?|habilidades?|rpg)\b/i,
  ],
  [
    "Economía",
    /\b(moneda|econom[ií]a|dinero|banco|tienda|precios?|subastas?|mercado|comercio|intercambio|casino|azar|apuestas?|pagos?)\b/i,
  ],
  [
    "Supervivencia",
    /\b(hogar|casas?|home|spawn|tumbas?|supervivencia|qol|calidad de vida|mochilas?|mascotas?|nuevos? jugadores?|bienvenida|rtp|tutorial)\b/i,
  ],
  [
    "Mundo",
    /\b(warps?|destinos?|teletransporte|mundo|waystones?|obeliscos?|navidad|navide[nñ]o?|eventos?|fiebre|miner[ií]a|biomas?|clima)\b/i,
  ],
  [
    "Utilidades",
    /\b(hub|men[uú]|comandos?|c[aá]mara|cinem[aá]tica|limpiador|lag|rendimiento|potenciadores?|boosters?)\b/i,
  ],
];

const TEXT_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".txt",
  ".lang",
  ".md",
]);

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function toPosix(value) {
  return value.split(path.sep).join("/");
}

function readJson(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    throw new Error(`No se pudo leer ${toPosix(path.relative(ROOT, filePath))}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `JSON inválido en ${toPosix(path.relative(ROOT, filePath))}: ${error.message}`,
    );
  }
}

function formatVersion(value) {
  if (Array.isArray(value)) {
    return value.map((part) => String(part)).join(".");
  }
  if (typeof value === "string") return value.trim();
  return "";
}

function stripFormattingCodes(value) {
  return String(value ?? "")
    .replace(/\u00A7[0-9a-fk-orx]/gi, "")
    .replace(/\u00A7/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeForSearch(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function folderToSlug(folder) {
  return String(folder)
    .toLowerCase()
    .replace(/_(addon|rp)$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function folderStem(folder, suffix) {
  const lower = String(folder).toLowerCase();
  const token = `_${suffix}`;
  return lower.endsWith(token) ? lower.slice(0, -token.length) : lower;
}

function listTextFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        results.push(full);
      }
    }
  }
  return results.sort();
}

/**
 * Busca todos los directorios que contienen un manifest.json bajo una carpeta
 * raíz (behavior_packs/ o resource_packs/). No entra dentro de un pack ya
 * detectado para no confundir archivos internos con subpacks.
 */
function findPackDirs(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const dirs = [];
  const visit = (dir) => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name, "en"));
    if (entries.some((entry) => entry.isFile() && entry.name === "manifest.json")) {
      dirs.push(dir);
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) visit(path.join(dir, entry.name));
    }
  };
  visit(rootDir);
  return dirs;
}

function discoverPacks(baseFolderName, kind, warnings) {
  const baseDir = path.join(ROOT, baseFolderName);
  return findPackDirs(baseDir).map((packDir) => {
    const manifestPath = path.join(packDir, "manifest.json");
    const manifest = readJson(manifestPath);
    const header = manifest.header && typeof manifest.header === "object" ? manifest.header : {};
    const relativePath = toPosix(path.relative(ROOT, packDir));
    const folder = path.basename(packDir);

    const name = typeof header.name === "string" ? header.name : "";
    const description = typeof header.description === "string" ? header.description : "";
    const version = formatVersion(header.version);
    const minEngineVersion = formatVersion(header.min_engine_version);
    const uuid = typeof header.uuid === "string" && header.uuid.trim() ? header.uuid.trim() : null;

    if (!name) warnings.push(`${relativePath}/manifest.json no tiene header.name`);
    if (!version) warnings.push(`${relativePath}/manifest.json no tiene header.version`);
    if (!minEngineVersion) {
      warnings.push(`${relativePath}/manifest.json no tiene header.min_engine_version`);
    }
    if (!uuid) warnings.push(`${relativePath}/manifest.json no tiene header.uuid`);
    if (!description) warnings.push(`${relativePath}/manifest.json no tiene header.description`);

    return {
      kind,
      folder,
      relativePath,
      manifestPath: `${relativePath}/manifest.json`,
      manifest,
      header: {
        name,
        description,
        version,
        minEngineVersion,
        uuid,
      },
      modules: Array.isArray(manifest.modules) ? manifest.modules : [],
      dependencies: Array.isArray(manifest.dependencies) ? manifest.dependencies : [],
    };
  });
}

function containsToken(text, token) {
  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])${escapeRegExp(token)}(?![A-Za-z0-9_])`,
  );
  return pattern.test(text);
}

/**
 * Empareja BP y RP:
 *  1) Coincidencia exacta de carpeta base: `<stem>_addon` <-> `<stem>_rp`
 *     (o mismo nombre de carpeta).
 *  2) Coincidencia documentada en README.md / AGENTS.md / guías: una misma
 *     línea menciona explícitamente la carpeta BP y la carpeta RP (así se
 *     asocia survival_plus_rp, RP unificado, con sus 3 Behavior Packs).
 */
function pairPacks(behaviorPacks, resourcePacks) {
  const bpByStem = new Map();
  for (const bp of behaviorPacks) {
    const stem = folderStem(bp.folder, "addon");
    if (!bpByStem.has(stem)) bpByStem.set(stem, []);
    bpByStem.get(stem).push(bp);
    if (!bpByStem.has(bp.folder.toLowerCase())) {
      bpByStem.set(bp.folder.toLowerCase(), [bp]);
    }
  }

  const rpToBps = new Map((resourcePacks ?? []).map((rp) => [rp, new Set()]));
  const bpToRps = new Map(behaviorPacks.map((bp) => [bp, new Set()]));
  const pairingReasons = new Map();

  for (const rp of resourcePacks) {
    const stem = folderStem(rp.folder, "rp");
    const matches = new Set();
    for (const candidate of bpByStem.get(stem) ?? []) matches.add(candidate);
    for (const candidate of bpByStem.get(rp.folder.toLowerCase()) ?? []) matches.add(candidate);
    for (const bp of matches) {
      rpToBps.get(rp).add(bp);
      bpToRps.get(bp).add(rp);
      pairingReasons.set(`${bp.folder} + ${rp.folder}`, "carpeta");
    }
  }

  const unmatchedRps = resourcePacks.filter((rp) => rpToBps.get(rp).size === 0);
  if (unmatchedRps.length > 0 && behaviorPacks.length > 0) {
    const docCandidates = [
      "README.md",
      "AGENTS.md",
      "GUIA_DETALLADA_ADDONS.md",
      "GUIA_JUGADORES.md",
    ];
    const docsDir = path.join(ROOT, "docs");
    if (fs.existsSync(docsDir)) {
      for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
          docCandidates.push(`docs/${entry.name}`);
        }
      }
    }

    for (const docRelative of docCandidates) {
      const docPath = path.join(ROOT, docRelative);
      if (!fs.existsSync(docPath)) continue;
      const lines = fs.readFileSync(docPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        for (const rp of unmatchedRps) {
          // Solo se consideran menciones al BP inmediatamente anteriores a la
          // mención del RP (declaración tipo "`bp` + `rp`" o lista de BP + RP).
          // Así se evita emparejar un BP que solo aparece como dependencia
          // mencionada más adelante en la misma línea.
          const rpPattern = new RegExp(
            `(?<![A-Za-z0-9_])${escapeRegExp(rp.folder)}(?![A-Za-z0-9_])`,
            "g",
          );
          let rpMatch;
          while ((rpMatch = rpPattern.exec(line))) {
            const leftContext = line.slice(Math.max(0, rpMatch.index - 180), rpMatch.index);
            for (const bp of behaviorPacks) {
              if (!containsToken(leftContext, bp.folder)) continue;
              rpToBps.get(rp).add(bp);
              bpToRps.get(bp).add(rp);
              if (!pairingReasons.has(`${bp.folder} + ${rp.folder}`)) {
                pairingReasons.set(`${bp.folder} + ${rp.folder}`, `docs:${docRelative}`);
              }
            }
          }
        }
      }
    }
  }

  return { rpToBps, bpToRps, pairingReasons };
}

function inferCategory(slug, rawName, summary) {
  if (CURATED_CATEGORY_BY_SLUG.has(slug)) {
    return CURATED_CATEGORY_BY_SLUG.get(slug);
  }
  const haystack = normalizeForSearch(`${slug} ${rawName} ${summary}`);
  for (const [category, pattern] of CATEGORY_FALLBACK_RULES) {
    if (pattern.test(haystack)) return category;
  }
  return "Sin clasificar";
}

function getManifestAddonsOrder() {
  const order = new Map();
  if (!fs.existsSync(MANIFEST_ADDONS_PATH)) return order;
  try {
    const manifestAddons = readJson(MANIFEST_ADDONS_PATH);
    let index = 0;
    for (const pack of Array.isArray(manifestAddons.packs) ? manifestAddons.packs : []) {
      if (pack && typeof pack.folder === "string" && !order.has(pack.folder)) {
        order.set(pack.folder, index++);
      }
    }
    for (const pack of Array.isArray(manifestAddons.resource_packs)
      ? manifestAddons.resource_packs
      : []) {
      if (pack && typeof pack.folder === "string" && !order.has(pack.folder)) {
        order.set(pack.folder, index++);
      }
    }
  } catch {
    // Si manifest_addons.json no se puede leer, se usa orden alfabético.
  }
  return order;
}

function readPackVersion(warnings) {
  if (!fs.existsSync(MANIFEST_ADDONS_PATH)) {
    warnings.push("manifest_addons.json no existe; packVersion queda como 'pendiente'");
    return "pendiente";
  }
  try {
    const data = readJson(MANIFEST_ADDONS_PATH);
    const version = typeof data.release_version === "string" ? data.release_version.trim() : "";
    if (!version) warnings.push("manifest_addons.json no tiene release_version");
    return version || "pendiente";
  } catch (error) {
    warnings.push(`No se pudo leer manifest_addons.json (${error.message}); packVersion = 'pendiente'`);
    return "pendiente";
  }
}

function buildAddons(behaviorPacks, resourcePacks, pairing) {
  const warnings = [];
  const usedSlugs = new Set();
  const makeUniqueSlug = (base, folder) => {
    let slug = folderToSlug(base) || folderToSlug(folder) || "addon";
    if (!usedSlugs.has(slug)) {
      usedSlugs.add(slug);
      return slug;
    }
    let suffix = 2;
    while (usedSlugs.has(`${slug}-${suffix}`)) suffix += 1;
    slug = `${slug}-${suffix}`;
    usedSlugs.add(slug);
    return slug;
  };

  const addons = [];

  for (const bp of behaviorPacks) {
    const pairedRps = [...(pairing.bpToRps.get(bp) ?? [])].sort((a, b) =>
      a.folder.localeCompare(b.folder, "en"),
    );
    const primaryRp = pairedRps[0] ?? null;
    if (pairedRps.length > 1) {
      warnings.push(
        `${bp.relativePath} tiene más de un RP emparejado (${pairedRps
          .map((rp) => rp.relativePath)
          .join(", ")}); uuids.rp usa el primero`,
      );
    }

    const slug = makeUniqueSlug(bp.folder, bp.folder);
    const rawName = bp.header.name;
    const cleanName = stripFormattingCodes(rawName) || bp.folder;
    const summary = stripFormattingCodes(bp.header.description);
    if (!summary) warnings.push(`${bp.relativePath} no tiene descripción para summary`);

    const sourcePaths = [bp.relativePath, ...pairedRps.map((rp) => rp.relativePath)];
    const version = bp.header.version || primaryRp?.header.version || "";
    const minEngineVersion =
      bp.header.minEngineVersion || primaryRp?.header.minEngineVersion || "";
    const packs = pairedRps.length > 0 ? ["BP", "RP"] : ["BP"];

    addons.push({
      slug,
      name: cleanName,
      rawName,
      version,
      packs,
      category: inferCategory(slug, rawName, summary),
      status: "estable",
      summary,
      uuids: {
        bp: bp.header.uuid,
        rp: primaryRp?.header.uuid ?? null,
      },
      dependencies: [],
      minEngineVersion,
      sourcePaths,
      detailDoc: `web-catalog/addons/${slug}.md`,
      // Metadatos internos (se eliminan antes de escribir el JSON).
      _primaryPack: bp,
      _pairedPacks: pairedRps,
    });
  }

  const pairedRpSet = new Set();
  for (const set of pairing.rpToBps.values()) {
    for (const bp of set) {
      const addon = addons.find((item) => item._primaryPack === bp);
      if (addon) {
        const rps = pairing.bpToRps.get(bp) ?? new Set();
        for (const rp of rps) pairedRpSet.add(rp);
      }
    }
  }

  for (const rp of resourcePacks) {
    if (pairedRpSet.has(rp)) continue;
    const slug = makeUniqueSlug(rp.folder, rp.folder);
    const rawName = rp.header.name;
    const cleanName = stripFormattingCodes(rawName) || rp.folder;
    const summary = stripFormattingCodes(rp.header.description);
    if (!summary) warnings.push(`${rp.relativePath} no tiene descripción para summary`);

    addons.push({
      slug,
      name: cleanName,
      rawName,
      version: rp.header.version,
      packs: ["RP"],
      category: inferCategory(slug, rawName, summary),
      status: "estable",
      summary,
      uuids: {
        bp: null,
        rp: rp.header.uuid,
      },
      dependencies: [],
      minEngineVersion: rp.header.minEngineVersion,
      sourcePaths: [rp.relativePath],
      detailDoc: `web-catalog/addons/${slug}.md`,
      _primaryPack: rp,
      _pairedPacks: [],
    });
    warnings.push(`${rp.relativePath} (RP) no se pudo emparejar con ningún Behavior Pack`);
  }

  // Orden inicial: el orden de manifest_addons.json y luego alfabético.
  const order = getManifestAddonsOrder();
  addons.sort((a, b) => {
    const aOrder = order.has(a._primaryPack.folder)
      ? order.get(a._primaryPack.folder)
      : Number.MAX_SAFE_INTEGER;
    const bOrder = order.has(b._primaryPack.folder)
      ? order.get(b._primaryPack.folder)
      : Number.MAX_SAFE_INTEGER;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.slug.localeCompare(b.slug, "en");
  });

  return { addons, warnings };
}

/**
 * Detecta dependencias entre addons con evidencia directa:
 *  - Nombres de carpeta de otro addon o UUIDs de otro pack citados en archivos
 *    de texto del propio addon (scripts, manifests, textos, etc.).
 *  - Eventos enviados con system.sendScriptEvent("ns:evento") o
 *    runCommand("scriptevent ns:evento") cuyo listener pertenece a otro addon
 *    (detectado por código que compara event.id/ev.id cerca del literal, o por
 *    coincidencia del namespace con la carpeta del addon).
 *  - Dependencias de manifest con uuid de otro pack.
 */
function computeDependencies(addons) {
  const folderOwners = new Map();
  const uuidOwners = new Map();
  const namespaceOwners = new Map();
  const addUuidOwner = (uuid, slug) => {
    if (!uuid) return;
    const key = uuid.toLowerCase();
    if (!uuidOwners.has(key)) uuidOwners.set(key, new Set());
    uuidOwners.get(key).add(slug);
  };

  for (const addon of addons) {
    const folders = addon.sourcePaths.map((sourcePath) => path.basename(sourcePath));
    for (const folder of folders) {
      if (!folderOwners.has(folder)) folderOwners.set(folder, new Set());
      folderOwners.get(folder).add(addon.slug);
    }
    addUuidOwner(addon.uuids.bp, addon.slug);
    addUuidOwner(addon.uuids.rp, addon.slug);

    const primaryFolder = path.basename(addon.sourcePaths[0] ?? "");
    const base = primaryFolder.replace(/_(addon|rp)$/i, "").toLowerCase();
    const compact = base.replace(/_/g, "");
    for (const candidate of [base, compact]) {
      if (!candidate) continue;
      if (!namespaceOwners.has(candidate)) namespaceOwners.set(candidate, new Set());
      namespaceOwners.get(candidate).add(addon.slug);
    }
  }

  // Cargar contenido de texto y JS de cada addon una sola vez.
  const contentCache = new Map();
  for (const addon of addons) {
    const textParts = [];
    const jsParts = [];
    for (const sourcePath of addon.sourcePaths) {
      const absDir = path.join(ROOT, sourcePath);
      for (const file of listTextFiles(absDir)) {
        try {
          const text = fs.readFileSync(file, "utf8");
          textParts.push(text);
          const ext = path.extname(file).toLowerCase();
          if (ext === ".js" || ext === ".mjs" || ext === ".cjs") jsParts.push(text);
        } catch {
          // Archivo ilegible: se omite del escaneo de dependencias.
        }
      }
    }
    contentCache.set(addon.slug, {
      text: textParts.join("\n"),
      js: jsParts.join("\n"),
      ownFolders: new Set(addon.sourcePaths.map((sourcePath) => path.basename(sourcePath))),
      ownUuids: new Set(
        [addon.uuids.bp, addon.uuids.rp]
          .filter((uuid) => typeof uuid === "string")
          .map((uuid) => uuid.toLowerCase()),
      ),
    });
  }

  // 1) Dueños de eventos scriptevent escuchados (contexto con event.id/ev.id).
  const handlerOwners = new Map();
  const eventLiteralRe = /["'`]([a-z][a-z0-9_]*:[a-z0-9_]+)["'`]/g;
  const handlerContextRe = /scriptEventReceive|event\.id|ev\.id|eventId/;
  for (const addon of addons) {
    const jsText = contentCache.get(addon.slug).js;
    eventLiteralRe.lastIndex = 0;
    let match;
    while ((match = eventLiteralRe.exec(jsText))) {
      const eventId = match[1];
      const lower = eventId.toLowerCase();
      if (lower.startsWith("sqlite:") || lower.startsWith("minecraft:")) continue;
      const start = Math.max(0, match.index - 280);
      const end = Math.min(jsText.length, match.index + match[0].length + 280);
      const context = jsText.slice(start, end);
      if (!handlerContextRe.test(context)) continue;
      if (!handlerOwners.has(eventId)) handlerOwners.set(eventId, new Set());
      handlerOwners.get(eventId).add(addon.slug);
    }
  }

  // 2) Dependencias por addon.
  const folderNames = [...folderOwners.keys()]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length || a.localeCompare(b, "en"));
  const folderRe = new RegExp(
    `(?<![A-Za-z0-9_])(${folderNames.map(escapeRegExp).join("|")})(?![A-Za-z0-9_])`,
    "g",
  );
  const sendEventRe = /sendScriptEvent\s*\(\s*["'`]([a-z][a-z0-9_]*:[a-z0-9_]+)["'`]/g;
  const commandEventRe = /scriptevent\s+([a-z][a-z0-9_]*:[a-z0-9_]+)/gi;

  for (const addon of addons) {
    const deps = new Set();
    const { text, js, ownFolders, ownUuids } = contentCache.get(addon.slug);

    // Referencias a carpetas de otros addons.
    folderRe.lastIndex = 0;
    let match;
    while ((match = folderRe.exec(text))) {
      const folder = match[1];
      if (ownFolders.has(folder)) continue;
      for (const owner of folderOwners.get(folder) ?? []) {
        if (owner !== addon.slug) deps.add(owner);
      }
    }

    // Referencias a UUIDs de otros packs.
    UUID_RE.lastIndex = 0;
    while ((match = UUID_RE.exec(text))) {
      const uuid = match[0].toLowerCase();
      if (ownUuids.has(uuid)) continue;
      for (const owner of uuidOwners.get(uuid) ?? []) {
        if (owner !== addon.slug) deps.add(owner);
      }
    }

    // Dependencias declaradas en manifest con UUID de otro pack.
    for (const dep of addon._primaryPack.dependencies ?? []) {
      const depUuid =
        (typeof dep.uuid === "string" && dep.uuid) ||
        (typeof dep.module_uuid === "string" && dep.module_uuid) ||
        "";
      if (!depUuid) continue;
      for (const owner of uuidOwners.get(depUuid.toLowerCase()) ?? []) {
        if (owner !== addon.slug) deps.add(owner);
      }
    }

    // Contratos scriptevent enviados por este addon.
    const sentEventIds = new Set();
    sendEventRe.lastIndex = 0;
    while ((match = sendEventRe.exec(js))) sentEventIds.add(match[1]);
    commandEventRe.lastIndex = 0;
    while ((match = commandEventRe.exec(js))) sentEventIds.add(match[1]);

    for (const eventId of sentEventIds) {
      const lower = eventId.toLowerCase();
      if (lower.startsWith("sqlite:") || lower.startsWith("minecraft:")) continue;
      let owners = handlerOwners.get(eventId);
      if (!owners || owners.size === 0) {
        const namespace = lower.split(":")[0];
        owners = namespaceOwners.get(namespace) ?? null;
      }
      if (!owners) continue;
      for (const owner of owners) {
        if (owner !== addon.slug) deps.add(owner);
      }
    }

    addon.dependencies = [...deps].sort((a, b) => a.localeCompare(b, "en"));
  }
}

function mergeAddonWithExisting(oldAddon, freshAddon) {
  const merged = { ...oldAddon };

  // Campos derivados de los manifests: siempre se actualizan.
  merged.slug = freshAddon.slug;
  merged.rawName = freshAddon.rawName;
  merged.version = freshAddon.version;
  merged.packs = freshAddon.packs;
  merged.uuids = freshAddon.uuids;
  merged.dependencies = freshAddon.dependencies;
  merged.minEngineVersion = freshAddon.minEngineVersion;
  merged.sourcePaths = freshAddon.sourcePaths;
  merged.detailDoc = freshAddon.detailDoc;

  // name: se actualiza salvo que el usuario lo haya personalizado respecto al
  // rawName anterior del manifest.
  const oldDerivedName = stripFormattingCodes(oldAddon.rawName);
  const hasCustomName =
    typeof oldAddon.name === "string" &&
    oldAddon.name.trim() !== "" &&
    oldAddon.name.trim() !== oldDerivedName;
  if (!hasCustomName) merged.name = freshAddon.name;

  // Campos editables a mano: se conservan si ya tienen valor.
  if (!(typeof oldAddon.summary === "string" && oldAddon.summary.trim() !== "")) {
    merged.summary = freshAddon.summary;
  }
  if (!(typeof oldAddon.category === "string" && oldAddon.category.trim() !== "")) {
    merged.category = freshAddon.category;
  }
  if (!(typeof oldAddon.status === "string" && oldAddon.status.trim() !== "")) {
    merged.status = freshAddon.status;
  }

  // Orden de campos del esquema, conservando campos extra personalizados.
  const ordered = {};
  const schemaOrder = [
    "slug",
    "name",
    "rawName",
    "version",
    "packs",
    "category",
    "status",
    "summary",
    "uuids",
    "dependencies",
    "minEngineVersion",
    "sourcePaths",
    "detailDoc",
  ];
  for (const key of schemaOrder) {
    if (Object.prototype.hasOwnProperty.call(merged, key)) ordered[key] = merged[key];
  }
  for (const key of Object.keys(merged)) {
    if (!Object.prototype.hasOwnProperty.call(ordered, key)) ordered[key] = merged[key];
  }
  return ordered;
}

function finalizeAddon(addon) {
  const clean = { ...addon };
  delete clean._primaryPack;
  delete clean._pairedPacks;
  const ordered = {};
  const schemaOrder = [
    "slug",
    "name",
    "rawName",
    "version",
    "packs",
    "category",
    "status",
    "summary",
    "uuids",
    "dependencies",
    "minEngineVersion",
    "sourcePaths",
    "detailDoc",
  ];
  for (const key of schemaOrder) {
    if (Object.prototype.hasOwnProperty.call(clean, key)) ordered[key] = clean[key];
  }
  return ordered;
}

function mergeCatalogAddons(freshAddons, existingCatalog) {
  const added = [];
  const removed = [];
  const preserved = [];

  if (!existingCatalog || !Array.isArray(existingCatalog.addons)) {
    return {
      addons: freshAddons.map(finalizeAddon),
      added: freshAddons.map((addon) => addon.slug),
      removed,
      preserved,
      hadExisting: false,
    };
  }

  const freshBySlug = new Map(freshAddons.map((addon) => [addon.slug, addon]));
  const result = [];
  const seen = new Set();

  for (const oldAddon of existingCatalog.addons) {
    const slug = typeof oldAddon?.slug === "string" ? oldAddon.slug : "";
    if (!slug) continue;
    const fresh = freshBySlug.get(slug);
    if (!fresh) {
      removed.push(slug);
      continue;
    }
    const merged = mergeAddonWithExisting(oldAddon, fresh);
    if (
      (oldAddon.category && oldAddon.category !== fresh.category) ||
      (oldAddon.status && oldAddon.status !== fresh.status) ||
      (oldAddon.summary && oldAddon.summary !== fresh.summary) ||
      (oldAddon.name && oldAddon.name !== fresh.name)
    ) {
      preserved.push(slug);
    }
    result.push(merged);
    seen.add(slug);
  }

  for (const fresh of freshAddons) {
    if (seen.has(fresh.slug)) continue;
    result.push(finalizeAddon(fresh));
    added.push(fresh.slug);
  }

  // Si el existente traía addons repetidos, se reportan como removidos.
  return { addons: result, added, removed, preserved, hadExisting: true };
}

function computeBedrockMinVersion(allPacks) {
  const counts = new Map();
  for (const pack of allPacks) {
    const version = pack.header.minEngineVersion;
    if (!version) continue;
    counts.set(version, (counts.get(version) ?? 0) + 1);
  }
  if (counts.size === 0) return "";
  const compareVersions = (a, b) => {
    const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
    const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
    for (let index = 0; index < Math.max(pa.length, pb.length); index += 1) {
      const diff = (pa[index] ?? 0) - (pb[index] ?? 0);
      if (diff !== 0) return diff;
    }
    return a.localeCompare(b, "en");
  };
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || compareVersions(b[0], a[0]))[0][0];
}

function countBy(items, keyFn) {
  const counts = new Map();
  for (const item of items) {
    const key = keyFn(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
}

function main() {
  const warnings = [];

  const behaviorPacks = discoverPacks("behavior_packs", "BP", warnings);
  const resourcePacks = discoverPacks("resource_packs", "RP", warnings);
  const allPacks = [...behaviorPacks, ...resourcePacks];

  const pairing = pairPacks(behaviorPacks, resourcePacks);
  const { addons: freshAddons, warnings: buildWarnings } = buildAddons(
    behaviorPacks,
    resourcePacks,
    pairing,
  );
  warnings.push(...buildWarnings);

  computeDependencies(freshAddons);

  // Detectar UUIDs duplicados entre distintos manifests (informativo).
  const uuidToPaths = new Map();
  for (const pack of allPacks) {
    if (!pack.header.uuid) continue;
    const key = pack.header.uuid.toLowerCase();
    if (!uuidToPaths.has(key)) uuidToPaths.set(key, []);
    uuidToPaths.get(key).push(pack.relativePath);
  }
  for (const [uuid, paths] of uuidToPaths) {
    if (paths.length > 1) warnings.push(`UUID duplicado ${uuid} en: ${paths.join(", ")}`);
  }

  let existingCatalog = null;
  if (fs.existsSync(CATALOG_PATH)) {
    try {
      existingCatalog = readJson(CATALOG_PATH);
    } catch (error) {
      throw new Error(
        `No se pudo leer el catálogo existente para preservar ediciones manuales: ${error.message}`,
      );
    }
  }

  const merged = mergeCatalogAddons(freshAddons, existingCatalog);
  const packVersion = readPackVersion(warnings);
  const bedrockMinVersion = computeBedrockMinVersion(allPacks);

  const catalog = {
    schemaVersion: SCHEMA_VERSION,
    projectName: PROJECT_NAME,
    repoUrl: REPO_URL,
    websiteUrl: WEBSITE_URL,
    license: { ...LICENSE_INFO },
    packVersion,
    bedrockMinVersion,
    generatedAt: new Date().toISOString(),
    stats: {
      totalAddons: merged.addons.length,
      behaviorPacks: behaviorPacks.length,
      resourcePacks: resourcePacks.length,
    },
    categories: [...CATEGORIES],
    docs: { ...GLOBAL_DOCS },
    addons: merged.addons,
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

  // --------------------------- Reporte en consola ---------------------------
  console.log("[export-web-catalog] Catálogo generado correctamente.");
  console.log(`  Ruta: ${toPosix(path.relative(ROOT, CATALOG_PATH))}`);
  console.log(`  Behavior Packs detectados: ${behaviorPacks.length}`);
  console.log(`  Resource Packs detectados: ${resourcePacks.length}`);
  console.log(`  Addons en catálogo: ${merged.addons.length}`);
  console.log(`  packVersion: ${packVersion} | bedrockMinVersion: ${bedrockMinVersion}`);

  const pairedAddons = merged.addons.filter((addon) => addon.packs.includes("RP"));
  console.log(`  Addons con BP+RP emparejados: ${pairedAddons.length}`);
  for (const addon of merged.addons) {
    const reasons = [];
    for (const sourcePath of addon.sourcePaths) {
      if (!sourcePath.startsWith("resource_packs/")) continue;
      const rpFolder = path.basename(sourcePath);
      const bpFolder = path.basename(addon.sourcePaths[0]);
      const reason = pairing.pairingReasons.get(`${bpFolder} + ${rpFolder}`);
      if (reason) reasons.push(`${rpFolder} (${reason})`);
    }
    if (reasons.length > 0) {
      console.log(`    - ${addon.slug}: ${reasons.join(", ")}`);
    }
  }

  if (merged.hadExisting) {
    console.log(
      `  Cambios vs catálogo previo: +${merged.added.length} nuevos, -${merged.removed.length} eliminados, ${merged.preserved.length} con ediciones manuales preservadas`,
    );
    if (merged.added.length > 0) console.log(`    Nuevos: ${merged.added.join(", ")}`);
    if (merged.removed.length > 0) console.log(`    Eliminados: ${merged.removed.join(", ")}`);
    if (merged.preserved.length > 0) {
      console.log(`    Preservados: ${merged.preserved.join(", ")}`);
    }
  }

  const categorySummary = countBy(merged.addons, (addon) => addon.category || "Sin clasificar");
  console.log(
    `  Categorías: ${categorySummary.map(([category, count]) => `${category} (${count})`).join(", ")}`,
  );

  const missingViews = merged.addons.filter(
    (addon) => !fs.existsSync(path.join(ROOT, addon.detailDoc)),
  );
  if (missingViews.length > 0) {
    console.log(
      `  detailDoc pendientes de redactar: ${missingViews.length}/${merged.addons.length} (solo existe web-catalog/addons/_TEMPLATE.md)`,
    );
  }

  if (warnings.length > 0) {
    console.log(`  Advertencias (${warnings.length}):`);
    for (const warning of warnings) console.log(`    - ${warning}`);
  } else {
    console.log("  Sin advertencias de datos.");
  }
}

main();
