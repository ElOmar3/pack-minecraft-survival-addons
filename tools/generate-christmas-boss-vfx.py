#!/usr/bin/env python3
"""
Fase 8B (v1.6.0) — Generador reproducible de VFX de combate, animaciones mejoradas
y rebalanceo de estadísticas BP para los 3 Jefes Navideños 2.0:
  - fcx:frost_golem_boss (Rey de la Escarcha)
  - fcx:krampus_boss (Krampus Navideño)
  - fcx:snow_colossus_boss (Coloso de Nieve)

Genera:
  - 6 partículas custom (.particle.json, format_version 1.10.0) en resource_packs/christmas_event_rp/particles/
  - Animaciones mejoradas en resource_packs/christmas_event_rp/animations/fcx_*_boss.animation.json
  - Rebalanceo BP en behavior_packs/christmas_event_addon/entities/fcx_*_boss.json
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RP_PARTICLES = ROOT / "resource_packs" / "christmas_event_rp" / "particles"
RP_ANIMATIONS = ROOT / "resource_packs" / "christmas_event_rp" / "animations"
BP_ENTITIES = ROOT / "behavior_packs" / "christmas_event_addon" / "entities"


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def make_particle(
    identifier: str,
    num_particles: int,
    max_lifetime: str,
    initial_speed: str,
    accel: list,
    drag: float,
    size_expr: str,
    gradient: dict,
    shape_key: str,
    shape_val: dict,
    material: str = "particles_add",
) -> dict:
    return {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": identifier,
                "basic_render_parameters": {
                    "material": material,
                    "texture": "textures/particle/fcx_spark",
                },
            },
            "components": {
                "minecraft:emitter_rate_instant": {
                    "num_particles": num_particles,
                },
                "minecraft:emitter_lifetime_once": {
                    "active_time": 0.15,
                },
                "minecraft:particle_lifetime_expression": {
                    "max_lifetime": max_lifetime,
                },
                "minecraft:particle_initial_speed": initial_speed,
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": accel,
                    "linear_drag_coefficient": drag,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [size_expr, size_expr],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {
                        "texture_width": 16,
                        "texture_height": 16,
                        "uv": [0, 0],
                        "uv_size": [16, 16],
                    },
                },
                "minecraft:particle_appearance_tinting": {
                    "color": {
                        "interpolant": "v.particle_age / v.particle_lifetime",
                        "gradient": gradient,
                    }
                },
                shape_key: shape_val,
            },
        },
    }


def generate_particles() -> None:
    particles = {
        "fcx_boss_telegraph_ice.particle.json": make_particle(
            identifier="fcx:boss_telegraph_ice",
            num_particles=28,
            max_lifetime="math.random(0.85, 1.15)",
            initial_speed="math.random(0.8, 1.8)",
            accel=[0, 1.2, 0],
            drag=1.8,
            size_expr="0.24 * (1.0 - v.particle_age / v.particle_lifetime * 0.45)",
            gradient={
                "0.0": "#FFFFFFFF",
                "0.25": "#FF6AF5FF",
                "0.65": "#FF1CA8FF",
                "1.0": "#0040C8FF",
            },
            shape_key="minecraft:emitter_shape_disc",
            shape_val={
                "radius": 2.2,
                "plane_normal": "y",
                "surface_only": True,
                "direction": [0, 1, 0],
            },
        ),
        "fcx_boss_telegraph_fire.particle.json": make_particle(
            identifier="fcx:boss_telegraph_fire",
            num_particles=28,
            max_lifetime="math.random(0.8, 1.1)",
            initial_speed="math.random(0.9, 2.0)",
            accel=[0, 1.5, 0],
            drag=1.7,
            size_expr="0.24 * (1.0 - v.particle_age / v.particle_lifetime * 0.45)",
            gradient={
                "0.0": "#FFFFF2AA",
                "0.30": "#FFFF7A1A",
                "0.70": "#FFE01E1E",
                "1.0": "#00800000",
            },
            shape_key="minecraft:emitter_shape_disc",
            shape_val={
                "radius": 2.2,
                "plane_normal": "y",
                "surface_only": True,
                "direction": [0, 1, 0],
            },
        ),
        "fcx_boss_shockwave_frost.particle.json": make_particle(
            identifier="fcx:boss_shockwave_frost",
            num_particles=46,
            max_lifetime="math.random(0.65, 1.05)",
            initial_speed="math.random(6.5, 11.5)",
            accel=[0, -1.8, 0],
            drag=2.4,
            size_expr="0.32 * (1.0 - v.particle_age / v.particle_lifetime * 0.65)",
            gradient={
                "0.0": "#FFFFFFFF",
                "0.25": "#FF9CF8FF",
                "0.65": "#FF2BB8FF",
                "1.0": "#001870CC",
            },
            shape_key="minecraft:emitter_shape_disc",
            shape_val={
                "radius": 0.9,
                "plane_normal": "y",
                "surface_only": True,
                "direction": "outwards",
            },
        ),
        "fcx_boss_coal_burst.particle.json": make_particle(
            identifier="fcx:boss_coal_burst",
            num_particles=42,
            max_lifetime="math.random(0.65, 1.15)",
            initial_speed="math.random(4.2, 8.8)",
            accel=[0, -2.6, 0],
            drag=2.3,
            size_expr="0.30 * (1.0 - v.particle_age / v.particle_lifetime * 0.55)",
            gradient={
                "0.0": "#FFFFEE88",
                "0.22": "#FFFF5A1F",
                "0.58": "#FFB81818",
                "0.85": "#FF3D1414",
                "1.0": "#00180808",
            },
            shape_key="minecraft:emitter_shape_sphere",
            shape_val={
                "radius": 0.45,
                "direction": "outwards",
            },
        ),
        "fcx_boss_blizzard_vortex.particle.json": make_particle(
            identifier="fcx:boss_blizzard_vortex",
            num_particles=48,
            max_lifetime="math.random(0.85, 1.35)",
            initial_speed="math.random(4.5, 9.2)",
            accel=[0, 1.6, 0],
            drag=1.9,
            size_expr="0.28 * (1.0 - v.particle_age / v.particle_lifetime * 0.50)",
            gradient={
                "0.0": "#FFFFFFFF",
                "0.35": "#FFD8F6FF",
                "0.75": "#FF7AD8FF",
                "1.0": "#00FFFFFF",
            },
            shape_key="minecraft:emitter_shape_disc",
            shape_val={
                "radius": 3.0,
                "plane_normal": "y",
                "surface_only": False,
                "direction": "outwards",
            },
        ),
        "fcx_boss_phase_aura.particle.json": make_particle(
            identifier="fcx:boss_phase_aura",
            num_particles=52,
            max_lifetime="math.random(0.95, 1.55)",
            initial_speed="math.random(4.5, 9.8)",
            accel=[0, 2.2, 0],
            drag=1.8,
            size_expr="0.30 * (1.0 - v.particle_age / v.particle_lifetime * 0.60)",
            gradient={
                "0.0": "#FFFFFFFF",
                "0.25": "#FFFFE055",
                "0.55": "#FF5CEEFF",
                "0.82": "#FFFF4258",
                "1.0": "#00FFFFFF",
            },
            shape_key="minecraft:emitter_shape_disc",
            shape_val={
                "radius": 1.3,
                "plane_normal": "y",
                "surface_only": True,
                "direction": [0, 1, 0],
            },
        ),
    }

    for fname, payload in particles.items():
        write_json(RP_PARTICLES / fname, payload)
    print(f"[OK] {len(particles)} partículas de Jefes 2.0 generadas en {RP_PARTICLES}")


def generate_animations() -> None:
    frost = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_frost_golem_boss.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 105) * 0.65", 0],
                        "rotation": ["math.sin(query.life_time * 52) * 2.4", 0, 0],
                    },
                    "head": {
                        "rotation": ["math.sin(query.life_time * 52) * 1.8", 0, 0],
                    },
                    "right_arm": {
                        "rotation": [
                            "math.sin(query.life_time * 105) * 4.5",
                            0,
                            "6.0 + math.cos(query.life_time * 105) * 2.6",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-math.sin(query.life_time * 105) * 4.5",
                            0,
                            "-6.0 - math.cos(query.life_time * 105) * 2.6",
                        ]
                    },
                },
            },
            "animation.fcx_frost_golem_boss.walk": {
                "loop": True,
                "bones": {
                    "right_leg": {
                        "rotation": [
                            "math.cos(query.modified_distance_moved * 38.17) * 40.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "left_leg": {
                        "rotation": [
                            "-math.cos(query.modified_distance_moved * 38.17) * 40.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "right_arm": {
                        "rotation": [
                            "-math.cos(query.modified_distance_moved * 38.17) * 36.0 * query.modified_move_speed",
                            0,
                            "4.0 * query.modified_move_speed",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "math.cos(query.modified_distance_moved * 38.17) * 36.0 * query.modified_move_speed",
                            0,
                            "-4.0 * query.modified_move_speed",
                        ]
                    },
                    "body": {
                        "position": [
                            0,
                            "math.abs(math.sin(query.modified_distance_moved * 38.17)) * 1.1 * query.modified_move_speed",
                            0,
                        ],
                        "rotation": [
                            "7.5 * query.modified_move_speed",
                            0,
                            "math.sin(query.modified_distance_moved * 38.17) * 4.5 * query.modified_move_speed",
                        ],
                    },
                },
            },
            "animation.fcx_frost_golem_boss.attack": {
                "loop": True,
                "bones": {
                    "right_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 128.0",
                            0,
                            "math.sin(variable.attack_time * 180.0) * 12.0",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 128.0",
                            0,
                            "-math.sin(variable.attack_time * 180.0) * 12.0",
                        ]
                    },
                    "body": {
                        "rotation": [
                            "math.sin(variable.attack_time * 180.0) * 20.0",
                            0,
                            0,
                        ]
                    },
                },
            },
            "animation.fcx_frost_golem_boss.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {
                        "rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]
                    }
                },
            },
        },
    }

    krampus = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_krampus_boss.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 120) * 0.55", 0],
                        "rotation": ["4.0 + math.sin(query.life_time * 60) * 2.5", 0, 0],
                    },
                    "head": {
                        "rotation": [
                            "math.sin(query.life_time * 60) * 2.0",
                            0,
                            "math.sin(query.life_time * 40) * 3.5",
                        ]
                    },
                    "right_arm": {
                        "rotation": [
                            "-8.0 + math.sin(query.life_time * 120) * 5.0",
                            0,
                            "7.5 + math.cos(query.life_time * 120) * 3.0",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-8.0 - math.sin(query.life_time * 120) * 5.0",
                            0,
                            "-7.5 - math.cos(query.life_time * 120) * 3.0",
                        ]
                    },
                },
            },
            "animation.fcx_krampus_boss.walk": {
                "loop": True,
                "bones": {
                    "right_leg": {
                        "rotation": [
                            "math.cos(query.modified_distance_moved * 42.0) * 48.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "left_leg": {
                        "rotation": [
                            "-math.cos(query.modified_distance_moved * 42.0) * 48.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "right_arm": {
                        "rotation": [
                            "-12.0 - math.cos(query.modified_distance_moved * 42.0) * 44.0 * query.modified_move_speed",
                            0,
                            "6.0 * query.modified_move_speed",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-12.0 + math.cos(query.modified_distance_moved * 42.0) * 44.0 * query.modified_move_speed",
                            0,
                            "-6.0 * query.modified_move_speed",
                        ]
                    },
                    "body": {
                        "position": [
                            0,
                            "math.abs(math.sin(query.modified_distance_moved * 42.0)) * 1.3 * query.modified_move_speed",
                            0,
                        ],
                        "rotation": [
                            "12.0 * query.modified_move_speed",
                            0,
                            "math.sin(query.modified_distance_moved * 42.0) * 4.2 * query.modified_move_speed",
                        ],
                    },
                },
            },
            "animation.fcx_krampus_boss.attack": {
                "loop": True,
                "bones": {
                    "right_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 122.0",
                            "-math.sin(variable.attack_time * 180.0) * 18.0",
                            "math.sin(variable.attack_time * 180.0) * 14.0",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 122.0",
                            "math.sin(variable.attack_time * 180.0) * 18.0",
                            "-math.sin(variable.attack_time * 180.0) * 14.0",
                        ]
                    },
                    "body": {
                        "rotation": [
                            "math.sin(variable.attack_time * 180.0) * 18.0",
                            0,
                            0,
                        ]
                    },
                },
            },
            "animation.fcx_krampus_boss.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {
                        "rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]
                    }
                },
            },
        },
    }

    colossus = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_snow_colossus_boss.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 88) * 0.6", 0],
                        "rotation": ["math.sin(query.life_time * 44) * 2.2", 0, 0],
                    },
                    "right_arm": {
                        "rotation": [
                            "math.sin(query.life_time * 88) * 4.2",
                            0,
                            "6.5 + math.cos(query.life_time * 88) * 2.4",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-math.sin(query.life_time * 88) * 4.2",
                            0,
                            "-6.5 - math.cos(query.life_time * 88) * 2.4",
                        ]
                    },
                },
            },
            "animation.fcx_snow_colossus_boss.walk": {
                "loop": True,
                "bones": {
                    "right_leg": {
                        "rotation": [
                            "math.cos(query.modified_distance_moved * 36.0) * 36.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "left_leg": {
                        "rotation": [
                            "-math.cos(query.modified_distance_moved * 36.0) * 36.0 * query.modified_move_speed",
                            0,
                            0,
                        ]
                    },
                    "right_arm": {
                        "rotation": [
                            "-math.cos(query.modified_distance_moved * 36.0) * 32.0 * query.modified_move_speed",
                            0,
                            "5.0 * query.modified_move_speed",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "math.cos(query.modified_distance_moved * 36.0) * 32.0 * query.modified_move_speed",
                            0,
                            "-5.0 * query.modified_move_speed",
                        ]
                    },
                    "body": {
                        "position": [
                            0,
                            "math.abs(math.sin(query.modified_distance_moved * 36.0)) * 1.2 * query.modified_move_speed",
                            0,
                        ],
                        "rotation": [
                            "6.0 * query.modified_move_speed",
                            0,
                            "math.sin(query.modified_distance_moved * 36.0) * 4.8 * query.modified_move_speed",
                        ],
                    },
                },
            },
            "animation.fcx_snow_colossus_boss.attack": {
                "loop": True,
                "bones": {
                    "right_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 125.0",
                            0,
                            "math.sin(variable.attack_time * 180.0) * 10.0",
                        ]
                    },
                    "left_arm": {
                        "rotation": [
                            "-math.sin(variable.attack_time * 180.0) * 125.0",
                            0,
                            "-math.sin(variable.attack_time * 180.0) * 10.0",
                        ]
                    },
                    "body": {
                        "rotation": [
                            "math.sin(variable.attack_time * 180.0) * 18.0",
                            0,
                            0,
                        ]
                    },
                },
            },
            "animation.fcx_snow_colossus_boss.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {
                        "rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]
                    }
                },
            },
        },
    }

    write_json(RP_ANIMATIONS / "fcx_frost_golem_boss.animation.json", frost)
    write_json(RP_ANIMATIONS / "fcx_krampus_boss.animation.json", krampus)
    write_json(RP_ANIMATIONS / "fcx_snow_colossus_boss.animation.json", colossus)
    print(f"[OK] 3 animaciones de Jefes 2.0 actualizadas en {RP_ANIMATIONS}")


def update_boss_bps() -> None:
    specs = {
        "fcx_frost_golem_boss.json": {
            "health": 750,
            "damage": 13,
            "movement": 0.27,
            "follow_range": (40, 48),
            "kb_res": 0.90,
            "melee_speed": 1.20,
            "xp": 180,
            "immunities": ["freezing", "fall", "drowning", "suffocation"],
        },
        "fcx_krampus_boss.json": {
            "health": 680,
            "damage": 12,
            "movement": 0.34,
            "follow_range": (44, 52),
            "kb_res": 0.70,
            "melee_speed": 1.25,
            "xp": 180,
            "immunities": ["fall", "drowning", "suffocation", "wither"],
        },
        "fcx_snow_colossus_boss.json": {
            "health": 850,
            "damage": 13,
            "movement": 0.24,
            "follow_range": (44, 52),
            "kb_res": 0.95,
            "melee_speed": 1.18,
            "xp": 210,
            "immunities": ["freezing", "fall", "drowning", "suffocation"],
        },
    }

    for fname, s in specs.items():
        fpath = BP_ENTITIES / fname
        data = json.loads(fpath.read_text(encoding="utf-8"))
        comps = data["minecraft:entity"]["components"]
        comps["minecraft:health"] = {"value": s["health"], "max": s["health"]}
        comps["minecraft:attack"] = {"damage": s["damage"]}
        comps["minecraft:movement"] = {"value": s["movement"]}
        comps["minecraft:follow_range"] = {
            "value": s["follow_range"][0],
            "max": s["follow_range"][1],
        }
        comps["minecraft:knockback_resistance"] = {"value": s["kb_res"]}
        comps["minecraft:fire_immune"] = {}
        comps["minecraft:behavior.melee_attack"] = {
            "priority": 2,
            "speed_multiplier": s["melee_speed"],
            "track_target": True,
        }
        comps["minecraft:behavior.nearest_attackable_target"] = {
            "priority": 1,
            "must_see": False,
            "reselect_targets": True,
            "within_radius": 40.0,
            "entity_types": [
                {
                    "filters": {
                        "test": "is_family",
                        "subject": "other",
                        "value": "player",
                    },
                    "max_dist": 40,
                }
            ],
        }
        comps["minecraft:experience_reward"] = {
            "on_death": f"query.last_hit_by_player ? {s['xp']} : 0"
        }
        comps["minecraft:damage_sensor"] = {
            "triggers": [
                {"cause": cause, "deals_damage": "no"}
                for cause in s["immunities"]
            ]
        }
        write_json(fpath, data)
    print(f"[OK] 3 entidades BP de Jefes 2.0 rebalanceadas en {BP_ENTITIES}")


def main() -> None:
    generate_particles()
    generate_animations()
    update_boss_bps()


if __name__ == "__main__":
    main()
