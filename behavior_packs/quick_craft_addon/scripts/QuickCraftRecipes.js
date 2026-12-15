// QuickCraftRecipes.js — Definiciones puras de compresión, descompresión y crafteos frecuentes vanilla Bedrock 1.26.0

export const CATEGORY_IDS = Object.freeze({
  COMPRESS_9TO1: "compress_9to1",
  COMPRESS_4TO1: "compress_4to1",
  DECOMPRESS: "decompress",
  QUICK_CRAFT: "quick_craft",
});

// Tamaños máximos conocidos en Bedrock 1.26 (default 64)
export const KNOWN_MAX_STACKS = Object.freeze({
  "minecraft:snowball": 16,
  "minecraft:ender_pearl": 16,
  "minecraft:egg": 16,
});

export function getKnownMaxStack(typeId) {
  return KNOWN_MAX_STACKS[String(typeId || "").toLowerCase()] || 64;
}

export const VANILLA_WOOD_FAMILIES = Object.freeze([
  { key: "oak", label: "Roble", planks: "minecraft:oak_planks", logs: ["minecraft:oak_log", "minecraft:oak_wood", "minecraft:stripped_oak_log", "minecraft:stripped_oak_wood"], count: 4 },
  { key: "spruce", label: "Abeto", planks: "minecraft:spruce_planks", logs: ["minecraft:spruce_log", "minecraft:spruce_wood", "minecraft:stripped_spruce_log", "minecraft:stripped_spruce_wood"], count: 4 },
  { key: "birch", label: "Abedul", planks: "minecraft:birch_planks", logs: ["minecraft:birch_log", "minecraft:birch_wood", "minecraft:stripped_birch_log", "minecraft:stripped_birch_wood"], count: 4 },
  { key: "jungle", label: "Jungla", planks: "minecraft:jungle_planks", logs: ["minecraft:jungle_log", "minecraft:jungle_wood", "minecraft:stripped_jungle_log", "minecraft:stripped_jungle_wood"], count: 4 },
  { key: "acacia", label: "Acacia", planks: "minecraft:acacia_planks", logs: ["minecraft:acacia_log", "minecraft:acacia_wood", "minecraft:stripped_acacia_log", "minecraft:stripped_acacia_wood"], count: 4 },
  { key: "dark_oak", label: "Roble Oscuro", planks: "minecraft:dark_oak_planks", logs: ["minecraft:dark_oak_log", "minecraft:dark_oak_wood", "minecraft:stripped_dark_oak_log", "minecraft:stripped_dark_oak_wood"], count: 4 },
  { key: "mangrove", label: "Mangle", planks: "minecraft:mangrove_planks", logs: ["minecraft:mangrove_log", "minecraft:mangrove_wood", "minecraft:stripped_mangrove_log", "minecraft:stripped_mangrove_wood"], count: 4 },
  { key: "cherry", label: "Cerezo", planks: "minecraft:cherry_planks", logs: ["minecraft:cherry_log", "minecraft:cherry_wood", "minecraft:stripped_cherry_log", "minecraft:stripped_cherry_wood"], count: 4 },
  { key: "pale_oak", label: "Roble Pálido", planks: "minecraft:pale_oak_planks", logs: ["minecraft:pale_oak_log", "minecraft:pale_oak_wood", "minecraft:stripped_pale_oak_log", "minecraft:stripped_pale_oak_wood"], count: 4 },
  { key: "crimson", label: "Carmesí", planks: "minecraft:crimson_planks", logs: ["minecraft:crimson_stem", "minecraft:crimson_hyphae", "minecraft:stripped_crimson_stem", "minecraft:stripped_crimson_hyphae"], count: 4 },
  { key: "warped", label: "Distorsionada", planks: "minecraft:warped_planks", logs: ["minecraft:warped_stem", "minecraft:warped_hyphae", "minecraft:stripped_warped_stem", "minecraft:stripped_warped_hyphae"], count: 4 },
  { key: "bamboo", label: "Bambú", planks: "minecraft:bamboo_planks", logs: ["minecraft:bamboo_block", "minecraft:stripped_bamboo_block"], count: 2 },
]);

export const ALL_VANILLA_PLANKS = Object.freeze(
  VANILLA_WOOD_FAMILIES.map((f) => f.planks)
);

export const COMPRESS_9TO1_RECIPES = Object.freeze([
  { id: "c_iron_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Hierro -> Bloque de Hierro", inputs: [{ match: ["minecraft:iron_ingot"], count: 9 }], output: { typeId: "minecraft:iron_block", count: 1 } },
  { id: "c_gold_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Oro -> Bloque de Oro", inputs: [{ match: ["minecraft:gold_ingot"], count: 9 }], output: { typeId: "minecraft:gold_block", count: 1 } },
  { id: "c_diamond_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Diamante -> Bloque de Diamante", inputs: [{ match: ["minecraft:diamond"], count: 9 }], output: { typeId: "minecraft:diamond_block", count: 1 } },
  { id: "c_emerald_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Esmeralda -> Bloque de Esmeralda", inputs: [{ match: ["minecraft:emerald"], count: 9 }], output: { typeId: "minecraft:emerald_block", count: 1 } },
  { id: "c_copper_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Cobre -> Bloque de Cobre", inputs: [{ match: ["minecraft:copper_ingot"], count: 9 }], output: { typeId: "minecraft:copper_block", count: 1 } },
  { id: "c_coal_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Carbón -> Bloque de Carbón", inputs: [{ match: ["minecraft:coal"], count: 9 }], output: { typeId: "minecraft:coal_block", count: 1 } },
  { id: "c_redstone_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Redstone -> Bloque de Redstone", inputs: [{ match: ["minecraft:redstone"], count: 9 }], output: { typeId: "minecraft:redstone_block", count: 1 } },
  { id: "c_lapis_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Lapislázuli -> Bloque de Lapislázuli", inputs: [{ match: ["minecraft:lapis_lazuli"], count: 9 }], output: { typeId: "minecraft:lapis_block", count: 1 } },
  { id: "c_netherite_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Netherite -> Bloque de Netherite", inputs: [{ match: ["minecraft:netherite_ingot"], count: 9 }], output: { typeId: "minecraft:netherite_block", count: 1 } },
  { id: "c_raw_iron_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Hierro Crudo -> Bloque Crudo", inputs: [{ match: ["minecraft:raw_iron"], count: 9 }], output: { typeId: "minecraft:raw_iron_block", count: 1 } },
  { id: "c_raw_gold_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Oro Crudo -> Bloque Crudo", inputs: [{ match: ["minecraft:raw_gold"], count: 9 }], output: { typeId: "minecraft:raw_gold_block", count: 1 } },
  { id: "c_raw_copper_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Cobre Crudo -> Bloque Crudo", inputs: [{ match: ["minecraft:raw_copper"], count: 9 }], output: { typeId: "minecraft:raw_copper_block", count: 1 } },
  { id: "c_iron_nugget", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Pepitas de Hierro -> Lingote", inputs: [{ match: ["minecraft:iron_nugget"], count: 9 }], output: { typeId: "minecraft:iron_ingot", count: 1 } },
  { id: "c_gold_nugget", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Pepitas de Oro -> Lingote", inputs: [{ match: ["minecraft:gold_nugget"], count: 9 }], output: { typeId: "minecraft:gold_ingot", count: 1 } },
  { id: "c_wheat_hay", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Trigo -> Fardo de Heno", inputs: [{ match: ["minecraft:wheat"], count: 9 }], output: { typeId: "minecraft:hay_block", count: 1 } },
  { id: "c_slime_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Bolas de Slime -> Bloque de Slime", inputs: [{ match: ["minecraft:slime_ball"], count: 9 }], output: { typeId: "minecraft:slime", count: 1 } },
  { id: "c_bone_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Polvo de Hueso -> Bloque de Hueso", inputs: [{ match: ["minecraft:bone_meal"], count: 9 }], output: { typeId: "minecraft:bone_block", count: 1 } },
  { id: "c_dried_kelp_block", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Alga Seca -> Bloque de Alga", inputs: [{ match: ["minecraft:dried_kelp"], count: 9 }], output: { typeId: "minecraft:dried_kelp_block", count: 1 } },
  { id: "c_packed_ice", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Hielo -> Hielo Compacto", inputs: [{ match: ["minecraft:ice"], count: 9 }], output: { typeId: "minecraft:packed_ice", count: 1 } },
  { id: "c_blue_ice", category: CATEGORY_IDS.COMPRESS_9TO1, label: "Hielo Compacto -> Hielo Azul", inputs: [{ match: ["minecraft:packed_ice"], count: 9 }], output: { typeId: "minecraft:blue_ice", count: 1 } },
]);

export const COMPRESS_4TO1_RECIPES = Object.freeze([
  { id: "c_quartz_block", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Cuarzo -> Bloque de Cuarzo", inputs: [{ match: ["minecraft:quartz"], count: 4 }], output: { typeId: "minecraft:quartz_block", count: 1 } },
  { id: "c_glowstone", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Polvo Luminoso -> Piedra Luminosa", inputs: [{ match: ["minecraft:glowstone_dust"], count: 4 }], output: { typeId: "minecraft:glowstone", count: 1 } },
  { id: "c_clay", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Bolas de Arcilla -> Bloque de Arcilla", inputs: [{ match: ["minecraft:clay_ball"], count: 4 }], output: { typeId: "minecraft:clay", count: 1 } },
  { id: "c_snow", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Bolas de Nieve -> Bloque de Nieve", inputs: [{ match: ["minecraft:snowball"], count: 4 }], output: { typeId: "minecraft:snow", count: 1 } },
  { id: "c_brick_block", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Ladrillos -> Bloque de Ladrillos", inputs: [{ match: ["minecraft:brick"], count: 4 }], output: { typeId: "minecraft:brick_block", count: 1 } },
  { id: "c_nether_brick", category: CATEGORY_IDS.COMPRESS_4TO1, label: "Ladrillos Nether -> Bloque Nether", inputs: [{ match: ["minecraft:netherbrick"], count: 4 }], output: { typeId: "minecraft:nether_brick", count: 1 } },
]);

// Nota: ordenamos Pepitas->Lingotes antes que Lingotes->Bloques para que "Comprimir Todo" convierta pepitas->lingotes y luego lingotes->bloques en cascada limpia.
export const ALL_COMPRESSION_RECIPES = Object.freeze([
  ...COMPRESS_9TO1_RECIPES.filter((r) => r.id === "c_iron_nugget" || r.id === "c_gold_nugget"),
  ...COMPRESS_9TO1_RECIPES.filter((r) => r.id !== "c_iron_nugget" && r.id !== "c_gold_nugget"),
  ...COMPRESS_4TO1_RECIPES,
]);

export const DECOMPRESS_RECIPES = Object.freeze([
  { id: "d_iron_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Hierro -> 9 Lingotes", inputs: [{ match: ["minecraft:iron_block"], count: 1 }], output: { typeId: "minecraft:iron_ingot", count: 9 } },
  { id: "d_gold_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Oro -> 9 Lingotes", inputs: [{ match: ["minecraft:gold_block"], count: 1 }], output: { typeId: "minecraft:gold_ingot", count: 9 } },
  { id: "d_diamond_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Diamante -> 9 Diamantes", inputs: [{ match: ["minecraft:diamond_block"], count: 1 }], output: { typeId: "minecraft:diamond", count: 9 } },
  { id: "d_emerald_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Esmeralda -> 9 Esmeraldas", inputs: [{ match: ["minecraft:emerald_block"], count: 1 }], output: { typeId: "minecraft:emerald", count: 9 } },
  { id: "d_copper_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Cobre -> 9 Lingotes", inputs: [{ match: ["minecraft:copper_block"], count: 1 }], output: { typeId: "minecraft:copper_ingot", count: 9 } },
  { id: "d_coal_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Carbón -> 9 Carbón", inputs: [{ match: ["minecraft:coal_block"], count: 1 }], output: { typeId: "minecraft:coal", count: 9 } },
  { id: "d_redstone_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Redstone -> 9 Polvo", inputs: [{ match: ["minecraft:redstone_block"], count: 1 }], output: { typeId: "minecraft:redstone", count: 9 } },
  { id: "d_lapis_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Lapislázuli -> 9 Lapis", inputs: [{ match: ["minecraft:lapis_block"], count: 1 }], output: { typeId: "minecraft:lapis_lazuli", count: 9 } },
  { id: "d_netherite_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Netherite -> 9 Lingotes", inputs: [{ match: ["minecraft:netherite_block"], count: 1 }], output: { typeId: "minecraft:netherite_ingot", count: 9 } },
  { id: "d_raw_iron_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque Hierro Crudo -> 9 Crudo", inputs: [{ match: ["minecraft:raw_iron_block"], count: 1 }], output: { typeId: "minecraft:raw_iron", count: 9 } },
  { id: "d_raw_gold_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque Oro Crudo -> 9 Crudo", inputs: [{ match: ["minecraft:raw_gold_block"], count: 1 }], output: { typeId: "minecraft:raw_gold", count: 9 } },
  { id: "d_raw_copper_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque Cobre Crudo -> 9 Crudo", inputs: [{ match: ["minecraft:raw_copper_block"], count: 1 }], output: { typeId: "minecraft:raw_copper", count: 9 } },
  { id: "d_hay_block", category: CATEGORY_IDS.DECOMPRESS, label: "Fardo de Heno -> 9 Trigo", inputs: [{ match: ["minecraft:hay_block"], count: 1 }], output: { typeId: "minecraft:wheat", count: 9 } },
  { id: "d_slime", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Slime -> 9 Bolas", inputs: [{ match: ["minecraft:slime"], count: 1 }], output: { typeId: "minecraft:slime_ball", count: 9 } },
  { id: "d_bone_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Hueso -> 9 Polvo de Hueso", inputs: [{ match: ["minecraft:bone_block"], count: 1 }], output: { typeId: "minecraft:bone_meal", count: 9 } },
  { id: "d_dried_kelp_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Alga -> 9 Algas Secas", inputs: [{ match: ["minecraft:dried_kelp_block"], count: 1 }], output: { typeId: "minecraft:dried_kelp", count: 9 } },
  { id: "d_quartz_block", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Cuarzo -> 4 Cuarzo", inputs: [{ match: ["minecraft:quartz_block"], count: 1 }], output: { typeId: "minecraft:quartz", count: 4 } },
  { id: "d_glowstone", category: CATEGORY_IDS.DECOMPRESS, label: "Piedra Luminosa -> 4 Polvo Luminoso", inputs: [{ match: ["minecraft:glowstone"], count: 1 }], output: { typeId: "minecraft:glowstone_dust", count: 4 } },
  { id: "d_clay", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Arcilla -> 4 Bolas", inputs: [{ match: ["minecraft:clay"], count: 1 }], output: { typeId: "minecraft:clay_ball", count: 4 } },
  { id: "d_snow", category: CATEGORY_IDS.DECOMPRESS, label: "Bloque de Nieve -> 4 Bolas de Nieve", inputs: [{ match: ["minecraft:snow"], count: 1 }], output: { typeId: "minecraft:snowball", count: 4 } },
]);

export const QUICK_CRAFT_PLANK_RECIPES = Object.freeze(
  VANILLA_WOOD_FAMILIES.flatMap((fam) =>
    fam.logs.map((logId) => ({
      id: `q_planks_${fam.key}_${logId.split(":")[1]}`,
      group: "planks",
      category: CATEGORY_IDS.QUICK_CRAFT,
      label: `Tablones de ${fam.label}`,
      inputs: [{ match: [logId], count: 1 }],
      output: { typeId: fam.planks, count: fam.count },
    }))
  )
);

export const QUICK_CRAFT_GROUPS = Object.freeze([
  {
    id: "q_group_planks",
    label: "Tablones desde Troncos",
    summary: "1 tronco -> 4 tablones (2 si bambú)",
    recipes: QUICK_CRAFT_PLANK_RECIPES,
  },
  {
    id: "q_group_sticks",
    label: "Palos (desde Tablones)",
    summary: "2 tablones -> 4 palos",
    recipes: [
      {
        id: "q_sticks_planks",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Palos desde Tablones",
        inputs: [{ match: ALL_VANILLA_PLANKS, count: 2 }],
        output: { typeId: "minecraft:stick", count: 4 },
      },
    ],
  },
  {
    id: "q_group_torches",
    label: "Antorchas",
    summary: "1 carbón/vegetal + 1 palo -> 4 antorchas",
    recipes: [
      {
        id: "q_torches_coal",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Antorchas (Carbón)",
        inputs: [{ match: ["minecraft:coal", "minecraft:charcoal"], count: 1 }, { match: ["minecraft:stick"], count: 1 }],
        output: { typeId: "minecraft:torch", count: 4 },
      },
    ],
  },
  {
    id: "q_group_chests",
    label: "Cofres",
    summary: "8 tablones -> 1 cofre",
    recipes: [
      {
        id: "q_chests",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Cofres",
        inputs: [{ match: ALL_VANILLA_PLANKS, count: 8 }],
        output: { typeId: "minecraft:chest", count: 1 },
      },
    ],
  },
  {
    id: "q_group_furnaces",
    label: "Hornos",
    summary: "8 roca/pizarra/piedra negra -> 1 horno",
    recipes: [
      {
        id: "q_furnaces",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Hornos",
        inputs: [{ match: ["minecraft:cobblestone", "minecraft:cobbled_deepslate", "minecraft:blackstone"], count: 8 }],
        output: { typeId: "minecraft:furnace", count: 1 },
      },
    ],
  },
  {
    id: "q_group_ladders",
    label: "Escaleras de Mano",
    summary: "7 palos -> 3 escaleras",
    recipes: [
      {
        id: "q_ladders",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Escaleras de Mano",
        inputs: [{ match: ["minecraft:stick"], count: 7 }],
        output: { typeId: "minecraft:ladder", count: 3 },
      },
    ],
  },
  {
    id: "q_group_rockets",
    label: "Cohetes Simples (Vuelo 1)",
    summary: "1 papel + 1 pólvora -> 3 cohetes",
    recipes: [
      {
        id: "q_rockets",
        category: CATEGORY_IDS.QUICK_CRAFT,
        label: "Cohetes de Fuego Artificial",
        inputs: [{ match: ["minecraft:paper"], count: 1 }, { match: ["minecraft:gunpowder"], count: 1 }],
        output: { typeId: "minecraft:firework_rocket", count: 3 },
      },
    ],
  },
]);
