// QuickCraftMenus.js — Menús UI táctiles seguros (@minecraft/server-ui 2.3.0) para /s:craftear y /s:admincrafteo

import { ItemStack, PlayerPermissionLevel, system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { ADDON_ID, ConfigStore } from "./ConfigStore.js";
import { ErrorReporter } from "./ErrorReporter.js";
import {
  ALL_COMPRESSION_RECIPES,
  CATEGORY_IDS,
  COMPRESS_4TO1_RECIPES,
  COMPRESS_9TO1_RECIPES,
  DECOMPRESS_RECIPES,
  QUICK_CRAFT_GROUPS,
} from "./QuickCraftRecipes.js";
import {
  QuickCraftEngine,
  planBatchOnSlots,
  snapshotContainerSlots,
} from "./QuickCraftEngine.js";

const STAFF_TAGS = new Set(["op", "OP", "admin", "Admin", "fcx.admin", "owner", "Owner"]);

export function isPlayerQuickCraftAdmin(player) {
  if (!player) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
  } catch {}
  try {
    if (player.isOp === true || (typeof player.isOp === "function" && player.isOp() === true)) return true;
  } catch {}
  try {
    if (typeof player.getTags === "function") {
      for (const tag of player.getTags()) {
        if (STAFF_TAGS.has(tag) || String(tag).startsWith("fcx_admin:badge_role:")) return true;
      }
    }
  } catch {}
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const role = globalThis.__sqlite_get_prop_v2__("fcx_limited_admin", player, "fcx_admin:visual_role_v1");
      if (role && String(role).trim()) return true;
    }
  } catch {}
  return false;
}

export function safeOpenForm(player, form, onSubmit, onCancel = null, attempt = 0) {
  if (!Boolean(player?.isValid)) return;
  try {
    form.show(player).then((response) => {
      if (!Boolean(player?.isValid)) return;
      if (response?.canceled) {
        if (response.cancelationReason === FormCancelationReason.UserBusy && attempt < 5) {
          system.runTimeout(() => safeOpenForm(player, form, onSubmit, onCancel, attempt + 1), 6);
          return;
        }
        if (typeof onCancel === "function") onCancel(response);
        return;
      }
      if (typeof onSubmit === "function") onSubmit(response);
    }).catch((err) => {
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "QuickCraftMenus.js", operation: "safeOpenForm", category: "ui" });
      if (typeof onCancel === "function") onCancel(null);
    });
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "QuickCraftMenus.js", operation: "safeOpenFormSync", category: "ui" });
    if (typeof onCancel === "function") onCancel(null);
  }
}

function getPlayerContainer(player) {
  return player?.getComponent?.("minecraft:inventory")?.container || null;
}

function makeItemStack(typeId, amount) {
  return new ItemStack(typeId, amount);
}

function playFeedbackSound(player, ok) {
  try {
    player.playSound?.(ok ? "random.orb" : "note.bass", {
      volume: 0.65,
      pitch: ok ? 1.15 : 0.85,
    });
  } catch {}
}

function getEnabledCompressionRecipes(cfg) {
  const out = [];
  for (const r of ALL_COMPRESSION_RECIPES) {
    if (r.category === CATEGORY_IDS.COMPRESS_9TO1 && cfg.compress9to1Enabled) out.push(r);
    else if (r.category === CATEGORY_IDS.COMPRESS_4TO1 && cfg.compress4to1Enabled) out.push(r);
  }
  return out;
}

function notifyTransactionResult(player, title, result) {
  if (!Boolean(player?.isValid)) return;
  if (result.ok) {
    playFeedbackSound(player, true);
    const summary = result.applied
      .slice(0, 4)
      .map((a) => `§f${a.outputProduced}× §b${a.label.split("->").pop().trim()}`)
      .join("§7, ");
    const extra = result.applied.length > 4 ? ` §8(+${result.applied.length - 4} más)` : "";
    player.sendMessage(`§a⚡ [Crafteo Rápido] §7${title}: ${summary}${extra}`);
    return;
  }

  playFeedbackSound(player, false);
  if (result.reason === "cooldown") {
    player.sendMessage("§e⏳ [Crafteo Rápido] Espera un instante antes de repetir la acción.");
  } else if (result.reason === "rollback") {
    player.sendMessage("§c⚠ [Crafteo Rápido] Operación revertida con seguridad para proteger tus ítems.");
  } else {
    player.sendMessage("§7[Crafteo Rápido] No tienes suficientes materiales elegibles o espacio libre disponible.");
  }
}

export function openTouchGuideMenu(player) {
  const body = [
    "§b§lBotón Táctil [x64] en Pocket y Classic UI",
    "",
    "§7El Resource Pack §eQuick Craft RP §7añade el botón azul §b§l[x64] §7junto a la ranura de resultado en:",
    " §f• Mesa de Crafteo (3×3) §7— Pocket y Classic",
    " §f• Inventario de Supervivencia (2×2) §7— Pocket y Classic",
    " §f• Cortapiedras §7— Pocket y Classic",
    "",
    "§a¿Cómo usarlo?",
    " §f1. §7Elige tu receta en el libro de recetas o arma la cuadrícula.",
    " §f2. §7Toca el botón §b[x64] §7una sola vez para fabricar el stack completo directo al inventario.",
    " §f3. §7Funciona con recetas vanilla y addons (§aSurvival+§7, §cPirotecnia§7, §bNavidad§7).",
    "",
    "§8Protección anti-dupe activa: el compresor /s:craftear ignora ítems renombrados, con lore, encantados o contenedores.",
  ].join("\n");

  const form = new ActionFormData()
    .title("§8📖 Guía Táctil [x64]")
    .body(body)
    .button("§7Volver al Menú");

  safeOpenForm(player, form, () => openQuickCraftMenu(player));
}

export function openDecompressSelectMenu(player) {
  const cfg = ConfigStore.getConfig();
  if (!cfg.enabled || !cfg.decompressEnabled) {
    player.sendMessage("§c[Crafteo Rápido] El descompresor está desactivado por un administrador.");
    return;
  }
  const container = getPlayerContainer(player);
  const slots = snapshotContainerSlots(container);

  const available = [];
  for (const r of DECOMPRESS_RECIPES) {
    const preview = planBatchOnSlots(slots, [r]);
    if (preview.totalCrafts > 0) {
      available.push({ recipe: r, preview });
    }
  }

  const form = new ActionFormData()
    .title("§8📦 Descomprimir Bloques")
    .body(
      available.length > 0
        ? "§7Solo convierte hasta llenar los espacios libres reales de tu inventario (nunca tira ítems al suelo)."
        : "§7No tienes bloques elegibles ni suficiente espacio libre para descomprimir."
    );

  for (const entry of available) {
    form.button(`§f${entry.recipe.label}\n§a→ ${entry.preview.totalOutputs} ítems §8(${entry.preview.totalCrafts} bloques)`);
  }
  form.button("§7Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= available.length) {
      openQuickCraftMenu(player);
      return;
    }
    const picked = available[res.selection];
    if (!picked) return;
    const tx = QuickCraftEngine.executeRecipesAtomic({
      player,
      container: getPlayerContainer(player),
      createItemStack: makeItemStack,
      recipes: [picked.recipe],
      tick: system.currentTick,
      config: ConfigStore.getConfig(),
    });
    notifyTransactionResult(player, "Descompresión", tx);
    openQuickCraftMenu(player);
  });
}

export function openQuickCraftStackMenu(player) {
  const cfg = ConfigStore.getConfig();
  if (!cfg.enabled || !cfg.quickCraftEnabled) {
    player.sendMessage("§c[Crafteo Rápido] Los crafteos frecuentes están desactivados por un administrador.");
    return;
  }
  const container = getPlayerContainer(player);
  const slots = snapshotContainerSlots(container);

  const form = new ActionFormData()
    .title("§8🔨 Crafteos Frecuentes en Stack")
    .body("§7Toca una receta para fabricar al instante todos los stacks posibles en tu inventario:");

  const previews = QUICK_CRAFT_GROUPS.map((grp) => ({
    grp,
    preview: planBatchOnSlots(slots, grp.recipes),
  }));

  for (const entry of previews) {
    const { grp, preview } = entry;
    const badge = preview.totalOutputs > 0
      ? `§aListo: +${preview.totalOutputs} uds.`
      : `§8${grp.summary}`;
    form.button(`§f${grp.label}\n${badge}`);
  }
  form.button("§7Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= previews.length) {
      openQuickCraftMenu(player);
      return;
    }
    const picked = previews[res.selection];
    if (!picked) return;
    const tx = QuickCraftEngine.executeRecipesAtomic({
      player,
      container: getPlayerContainer(player),
      createItemStack: makeItemStack,
      recipes: picked.grp.recipes,
      tick: system.currentTick,
      config: ConfigStore.getConfig(),
    });
    notifyTransactionResult(player, picked.grp.label, tx);
    openQuickCraftStackMenu(player);
  });
}

export function openQuickCraftMenu(player) {
  const cfg = ConfigStore.getConfig();
  if (!cfg.enabled) {
    player.sendMessage("§c[Crafteo Rápido] El sistema está desactivado temporalmente por un administrador.");
    return;
  }

  const container = getPlayerContainer(player);
  const slots = snapshotContainerSlots(container);

  const compressRecipes = getEnabledCompressionRecipes(cfg);
  const compressPreview = compressRecipes.length > 0
    ? planBatchOnSlots(slots, compressRecipes)
    : { totalOutputs: 0, totalCrafts: 0 };

  const decompressPreview = cfg.decompressEnabled
    ? planBatchOnSlots(slots, DECOMPRESS_RECIPES)
    : { totalOutputs: 0, totalCrafts: 0 };

  let quickReadyGroups = 0;
  if (cfg.quickCraftEnabled) {
    for (const g of QUICK_CRAFT_GROUPS) {
      if (planBatchOnSlots(slots, g.recipes).totalCrafts > 0) quickReadyGroups++;
    }
  }

  const form = new ActionFormData()
    .title("§8⚡ Crafteo Rápido FCX")
    .body(
      "§7Optimizado para móvil y PC con protección anti-dupe atómica.\n" +
      `§7Compresor disponible: §b${compressPreview.totalOutputs} bloques §7| Descomprimir: §e${decompressPreview.totalOutputs} ítems`
    );

  const actions = [];

  if (compressRecipes.length > 0) {
    form.button(
      `§b§lComprimir Todo (9→1 y 4→1)\n` +
      (compressPreview.totalOutputs > 0 ? `§a+${compressPreview.totalOutputs} bloques/lingotes listos` : "§8Minerales, pepitas, hielo, trigo, cuarzo")
    );
    actions.push("compress_all");
  }

  if (cfg.decompressEnabled) {
    form.button(
      `§e§lDescomprimir Todo (1→9 / 1→4)\n` +
      (decompressPreview.totalOutputs > 0 ? `§a+${decompressPreview.totalOutputs} ítems (respeta slots libres)` : "§8Deshacer bloques sin perder ítems")
    );
    actions.push("decompress_all");

    form.button("§6📦 Elegir Bloque a Descomprimir\n§8Vista por bloque individual");
    actions.push("decompress_pick");
  }

  if (cfg.quickCraftEnabled) {
    form.button(
      `§a§lCrafteos Rápidos en Stack\n` +
      (quickReadyGroups > 0 ? `§a${quickReadyGroups} recetas listas en inventario` : "§8Tablones, palos, antorchas, cohetes...")
    );
    actions.push("quick_craft");
  }

  form.button("§d📖 Guía Rápida Táctil [x64]\n§8Uso en Pocket UI, Classic UI y Cortapiedras");
  actions.push("guide");

  form.button("§cCerrar");
  actions.push("close");

  safeOpenForm(player, form, (res) => {
    const action = actions[res.selection];
    if (action === "compress_all") {
      const tx = QuickCraftEngine.executeRecipesAtomic({
        player,
        container: getPlayerContainer(player),
        createItemStack: makeItemStack,
        recipes: getEnabledCompressionRecipes(ConfigStore.getConfig()),
        tick: system.currentTick,
        config: ConfigStore.getConfig(),
      });
      notifyTransactionResult(player, "Compresión", tx);
      openQuickCraftMenu(player);
    } else if (action === "decompress_all") {
      const tx = QuickCraftEngine.executeRecipesAtomic({
        player,
        container: getPlayerContainer(player),
        createItemStack: makeItemStack,
        recipes: DECOMPRESS_RECIPES,
        tick: system.currentTick,
        config: ConfigStore.getConfig(),
      });
      notifyTransactionResult(player, "Descompresión", tx);
      openQuickCraftMenu(player);
    } else if (action === "decompress_pick") {
      openDecompressSelectMenu(player);
    } else if (action === "quick_craft") {
      openQuickCraftStackMenu(player);
    } else if (action === "guide") {
      openTouchGuideMenu(player);
    }
  });
}

export function openAdminQuickCraftMenu(player) {
  if (!isPlayerQuickCraftAdmin(player)) {
    player.sendMessage("§c[Crafteo Rápido] No tienes permisos de administrador para /s:admincrafteo.");
    return;
  }
  const cfg = ConfigStore.getConfig();
  const form = new ModalFormData()
    .title("§4⚙ Admin — Crafteo Rápido")
    .toggle("Addon Activo Global (/s:craftear)", { defaultValue: cfg.enabled })
    .toggle("Compresor 9→1 (Minerales, Hielo, Trigo...)", { defaultValue: cfg.compress9to1Enabled })
    .toggle("Compresor 4→1 (Cuarzo, Nieve, Arcilla...)", { defaultValue: cfg.compress4to1Enabled })
    .toggle("Descompresor Seguro (1→9 / 1→4)", { defaultValue: cfg.decompressEnabled })
    .toggle("Crafteos Frecuentes en Stack (Tablones, Cohetes...)", { defaultValue: cfg.quickCraftEnabled });

  safeOpenForm(player, form, (res) => {
    const vals = res?.formValues;
    if (!Array.isArray(vals) || vals.length < 5) return;
    const next = ConfigStore.updateConfig({
      enabled: Boolean(vals[0]),
      compress9to1Enabled: Boolean(vals[1]),
      compress4to1Enabled: Boolean(vals[2]),
      decompressEnabled: Boolean(vals[3]),
      quickCraftEnabled: Boolean(vals[4]),
    });
    player.sendMessage(
      `§a⚡ [Admin Crafteo Rápido] §7Guardado en SQLite V3. Global: ${next.enabled ? "§aON" : "§cOFF"} ` +
      `§7| 9→1: ${next.compress9to1Enabled ? "§aON" : "§cOFF"} §7| 4→1: ${next.compress4to1Enabled ? "§aON" : "§cOFF"} ` +
      `§7| Descomp.: ${next.decompressEnabled ? "§aON" : "§cOFF"} §7| Stack: ${next.quickCraftEnabled ? "§aON" : "§cOFF"}`
    );
  });
}
