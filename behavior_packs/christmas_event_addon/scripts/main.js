import { world, system } from "@minecraft/server";

const ADDON_TAG = "[FCX Navidad]";

system.run(() => {
  try {
    console.warn(`${ADDON_TAG} christmas_event_addon inicializado (Fase 5B base).`);
  } catch (err) {
    console.warn(`${ADDON_TAG} Error de arranque: ${err}`);
  }
});

// Punto de enganche base preparado para Fase 5C (airdrops, NPC Santa y recompensas)
world.afterEvents.worldLoad.subscribe(() => {
  try {
    console.warn(`${ADDON_TAG} Mundo cargado; listo para módulos de evento navideño.`);
  } catch (err) {
    console.warn(`${ADDON_TAG} Error en worldLoad: ${err}`);
  }
});
