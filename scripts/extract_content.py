#!/usr/bin/env python3
"""从狩魂者空白卡 xlsx 与规则书 markdown 抽取结构化内容。

输出到 content/*.json。脚本只负责抽取，不做业务判断；
冲突与缺失由 validate_content.py 统一报告。
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(os.environ.get("SOUL_HUNTER_ROOT", "/Volumes/跑团/规则/狩魂者"))
def find_workbook() -> Path:
    """空白卡文件名会随整理变动，在常见目录里取第一个 xlsx"""
    for base in (ROOT / "杂项", ROOT / "狩魂者卡"):
        if base.is_dir():
            candidates = sorted(base.glob("*.xlsx"))
            if candidates:
                return candidates[0]
    raise FileNotFoundError("没有找到狩魂者空白卡 xlsx")


XLSX = find_workbook()
RULES = ROOT / "规则书"
EDGE_GUIDE = RULES / "7 拓展" / "边缘人指南.md"
EDGE_DIR = RULES / "7 拓展" / "边缘人扮演指南"
OUT = Path(__file__).resolve().parent.parent / "content"

# 只有边缘人需要玩家勾选启用；侠界、刘航枪术、韦迟符咒直接并入核心内容。
EDGE_EXPANSION = "edge-dweller"

EXPANSIONS = [
    {"id": EDGE_EXPANSION, "name": "边缘人"},
]

RULES_META = {
    "rulesVersion": "1.0.1",
    "attributes": [
        {"id": "body", "name": "体魄"},
        {"id": "mind", "name": "智慧"},
        {"id": "soul", "name": "心魂"},
    ],
    "skills": [
        {"id": "athletics", "name": "运动", "attribute": "body"},
        {"id": "operation", "name": "操作", "attribute": "mind"},
        {"id": "stealth", "name": "隐秘", "attribute": "mind"},
        {"id": "investigation", "name": "调查", "attribute": "mind"},
        {"id": "insight", "name": "洞察", "attribute": "soul"},
        {"id": "persuasion", "name": "说服", "attribute": "soul"},
        {"id": "hunter-lore", "name": "狩魂学识", "attribute": None},
    ],
    "grades": [
        {"grade": "E", "value": 1},
        {"grade": "D", "value": 2},
        {"grade": "C", "value": 3},
        {"grade": "B", "value": 4},
        {"grade": "A", "value": 5},
        {"grade": "S", "value": 6},
        {"grade": "SS", "value": 7},
        {"grade": "SSS", "value": 8},
        {"grade": "SSS+", "value": 9},
    ],
    "insightThresholds": [
        {"insight": 10, "unlock": "specialty", "label": "获得一项自选专长"},
        {"insight": 12, "unlock": "soulWeapon", "label": "获得灵魂武器"},
        {"insight": 14, "unlock": "ultimate1", "label": "习得一挡狩魂绝技"},
        {"insight": 16, "unlock": "specialty2", "label": "获得另一项自选专长"},
        {"insight": 18, "unlock": "ultimate2", "label": "习得二挡狩魂绝技"},
    ],
    "base": {
        "insight": 9,
        "attributeMin": 1,
        "attributeMaxAtCreation": 5,
        "attributeMax": 9,
        "hpBase": 5,
        "mpBase": 5,
        "defense": 10,
        "itemPoints": 3,
        "stylePoints": 10,
        "stylePointsMax": 100,
        "expMax": 10,
    },
    "growthCosts": {"insight": 6, "imprint": 4, "experienceTag": 4},
    "limits": {
        "abilityTags": 3,
        "abilityTagsHighSoul": 4,
        "abilityChars": 80,
        "abilityCharsHighSoul": 100,
        "experienceTags": 3,
        "soulWeaponImprints": "soulStrength",
        "specialties": 2,
        "ultimates": 2,
    },
    "expansions": EXPANSIONS,
}


def clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value)
    text = text.replace("\u3000", " ")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return text.strip()


def flag(value: Any) -> bool:
    return clean(value) in {"☑", "√", "是", "True", "true", "1"}


def write_json(name: str, payload: Any) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(OUT.parent)}")


def section_for(row: int, ranges: list[tuple[int, int, str | None]]) -> str | None:
    for start, end, expansion in ranges:
        if start <= row <= end:
            return expansion
    return None


def parse_martial(wb: openpyxl.Workbook) -> list[dict[str, Any]]:
    ws = wb["武技"]
    source_sections = [(62, 76, "liuhang-spear")]
    items: list[dict[str, Any]] = []
    for row in range(4, ws.max_row + 1):
        name = clean(ws[f"B{row}"].value)
        if not name or name.startswith("官方拓展"):
            continue
        items.append(
            {
                "id": f"martial.{name}",
                "kind": "martial",
                "name": name,
                "expansion": None,
                "sourceExpansion": section_for(row, source_sections),
                "category": None,
                "cost": clean(ws[f"C{row}"].value),
                "target": clean(ws[f"D{row}"].value),
                "support": flag(ws[f"E{row}"].value),
                "secret": flag(ws[f"F{row}"].value),
                "effect": clean(ws[f"G{row}"].value),
                "flavor": clean(ws[f"H{row}"].value),
                "source": {"sheet": "武技", "row": row},
            }
        )
    return items


def parse_spells(wb: openpyxl.Workbook) -> list[dict[str, Any]]:
    ws = wb["术法"]
    source_sections = [(135, 150, "weichi-talisman")]
    items: list[dict[str, Any]] = []
    # 152 行起是已移除的《失序症》联动，不再抽取
    for row in range(4, min(ws.max_row + 1, 152)):
        name = clean(ws[f"B{row}"].value)
        if not name or name.startswith("官方拓展"):
            continue
        items.append(
            {
                "id": f"spell.{name}",
                "kind": "spell",
                "name": name,
                "expansion": None,
                "sourceExpansion": section_for(row, source_sections),
                "category": clean(ws[f"E{row}"].value),
                "type": clean(ws[f"G{row}"].value),
                "cost": clean(ws[f"C{row}"].value),
                "target": clean(ws[f"D{row}"].value),
                "secret": flag(ws[f"F{row}"].value),
                "effect": clean(ws[f"H{row}"].value),
                "flavor": clean(ws[f"I{row}"].value),
                "source": {"sheet": "术法", "row": row},
            }
        )
    return items


def parse_imprints(wb: openpyxl.Workbook) -> list[dict[str, Any]]:
    ws = wb["灵能印记"]
    items: list[dict[str, Any]] = []
    for row in range(4, 30):
        name = clean(ws[f"B{row}"].value)
        if not name:
            continue
        items.append(
            {
                "id": f"imprint.{name}",
                "kind": "imprint",
                "name": name,
                "expansion": None,
                "description": clean(ws[f"E{row}"].value),
                "source": {"sheet": "灵能印记", "row": row},
            }
        )
    return items


def parse_specialties(wb: openpyxl.Workbook) -> list[dict[str, Any]]:
    ws = wb["专长"]
    items: list[dict[str, Any]] = []
    for row in range(4, 33):
        name = clean(ws[f"B{row}"].value)
        if not name:
            continue
        items.append(
            {
                "id": f"specialty.{name}",
                "kind": "specialty",
                "name": name,
                "expansion": None,
                "description": clean(ws[f"C{row}"].value),
                "source": {"sheet": "专长", "row": row},
            }
        )
    return items


ULTIMATE_NAME_CORRECTIONS = {
    # xlsx 与规则书不一致：规则书为「狩猎哨兵」
    "狞猎哨兵": "狩猎哨兵",
}


def parse_ultimates(wb: openpyxl.Workbook) -> list[dict[str, Any]]:
    ws = wb["绝技"]
    items: list[dict[str, Any]] = []
    tier = ""
    for row in range(4, 15):
        raw_name = clean(ws[f"B{row}"].value)
        if not raw_name:
            continue
        name = ULTIMATE_NAME_CORRECTIONS.get(raw_name, raw_name)
        if clean(ws[f"G{row}"].value):
            tier = clean(ws[f"G{row}"].value).replace("\n", "")
        item = {
            "id": f"ultimate.{name}",
            "kind": "ultimate",
            "name": name,
            "expansion": None,
            "tier": 2 if "二" in tier else 1,
            "soul": clean(ws[f"C{row}"].value),
            "domain": clean(ws[f"D{row}"].value),
            "description": clean(ws[f"E{row}"].value),
            "effect": clean(ws[f"F{row}"].value),
            "source": {"sheet": "绝技", "row": row},
        }
        if name != raw_name:
            item["originalName"] = raw_name
        items.append(item)
    return items


STYLE_SECTIONS = [
    (4, 30, None),
    (40, 57, EDGE_EXPANSION),
]

STYLE_SOURCE_SECTIONS = [
    (40, 57, EDGE_EXPANSION),
    (58, 70, "xiajie"),
    (71, 83, "liuhang-spear"),
    (84, 96, "weichi-talisman"),
]

COST_RE = re.compile(r"^(\d+)\s*(?:点)?\s*时髦值")


def split_action(text: str) -> tuple[str, str]:
    for sep in ("-", "－", "—"):
        if sep in text:
            name, effect = text.split(sep, 1)
            return name.strip(), effect.strip()
    return text.strip(), ""


def parse_styles(wb: openpyxl.Workbook) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    ws = wb["时髦动作"]
    actions: list[dict[str, Any]] = []
    styles: list[dict[str, Any]] = []
    current_style = ""
    # 97 行起是已移除的《失序症》联动与《子夜生物改造》，不再抽取
    for row in range(4, min(ws.max_row + 1, 97)):
        b = clean(ws[f"B{row}"].value)
        c = clean(ws[f"C{row}"].value)
        d = clean(ws[f"D{row}"].value)

        if b.startswith("官方拓展") or b.startswith("如需") or b.startswith("自创时髦动作"):
            continue
        if b == "时髦风格" and c == "消耗":
            continue

        if b and b not in {"时髦风格"}:
            current_style = b

        expansion = section_for(row, STYLE_SECTIONS)
        source_expansion = section_for(row, STYLE_SOURCE_SECTIONS)
        if not c and not d:
            continue

        cost_match = COST_RE.match(c)
        if cost_match and d:
            name, effect = split_action(d)
            actions.append(
                {
                    "id": f"styleAction.{current_style}.{name}",
                    "kind": "styleAction",
                    "name": name,
                    "style": current_style,
                    "cost": int(cost_match.group(1)),
                    "effect": effect,
                    "expansion": expansion,
                    "sourceExpansion": source_expansion,
                    "source": {"sheet": "时髦动作", "row": row},
                }
            )
            continue

        if c and not cost_match and not d:
            styles.append(
                {
                    "id": f"style.{current_style}",
                    "kind": "style",
                    "name": current_style,
                    "expansion": expansion,
                    "sourceExpansion": source_expansion,
                    "description": c,
                    "source": {"sheet": "时髦动作", "row": row},
                }
            )

    # 以动作为准推导风格包；描述作为补充。
    descriptions = {s["name"]: s["description"] for s in styles}
    grouped: dict[tuple[str, str | None, str | None], list[dict[str, Any]]] = {}
    for action in actions:
        key = (action["style"], action["expansion"], action["sourceExpansion"])
        grouped.setdefault(key, []).append(action)

    derived: list[dict[str, Any]] = []
    for (style_name, expansion, source_expansion), group in grouped.items():
        derived.append(
            {
                "id": f"style.{style_name}" + (f".{expansion}" if expansion else ""),
                "kind": "style",
                "name": style_name,
                "expansion": expansion,
                "sourceExpansion": source_expansion,
                "description": descriptions.get(style_name, ""),
                "actionIds": [a["id"] for a in group],
                "costs": sorted({a["cost"] for a in group}),
            }
        )
    return actions, derived


FALLBACK_BOND_TAGS: dict[str, str] = {
    "族誉": "你熟知正统狩魂世家的教诲",
    "衣钵": "你掌握一些祖上流传的狩魂心得",
    "家学": "你熟知世代传承的家族狩魂理论",
    "族宝": "你了解一些驾驭神秘族宝的诀窍",
    "镇厄": "你熟知一些维持古老封印的技巧",
    "遗志": "你了解一些机密狩魂任务的线索",
    "复兴": "你了解一些狩魂名门的过往秘辛",
    "血仇": "你熟悉致命强敌留下的灵力痕迹",
    "引路": "你掌握一些前辈指点的避险技巧",
    "孽缘": "你熟悉追查离奇失踪事件的线索",
}


def parse_bond_tags() -> dict[str, str]:
    """2.6 的羁绊—经历标签示例表，用于建卡时自动带入标签"""
    path = RULES / "2 第二章 成为狩魂者" / "2.6 提升你的狩魂者.md"
    tags: dict[str, str] = dict(FALLBACK_BOND_TAGS)
    if not path.exists():
        return tags
    text = path.read_text(encoding="utf-8")
    in_table = False
    for line in text.splitlines():
        if line.startswith("| 羁绊 |"):
            in_table = True
            continue
        if not in_table:
            continue
        if not line.startswith("|"):
            break
        match = re.match(r"^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$", line)
        if not match:
            continue
        name, tag = match.groups()
        if set(name) <= set("-: "):
            continue
        tags[name] = tag
    return tags


def parse_bonds() -> list[dict[str, Any]]:
    path = RULES / "2 第二章 成为狩魂者" / "2.2 创建狩魂者羁绊.md"
    text = path.read_text(encoding="utf-8")
    bonus_tags = parse_bond_tags()
    items: list[dict[str, Any]] = []
    current = ""
    for line in text.splitlines():
        if line.startswith("## "):
            current = line[3:].strip()
            continue
        match = re.match(r"^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|$", line)
        if not match or not current:
            continue
        roll, name, description = match.groups()
        if name in {"羁绊", "---"}:
            continue
        items.append(
            {
                "id": f"bond.{current}.{name}",
                "kind": "bond",
                "category": current,
                "roll": int(roll),
                "name": name,
                "description": description.strip(),
                "expansion": None,
                "experienceTag": bonus_tags.get(name, ""),
            }
        )
    return items


EDGE_CATEGORIES = ("指引", "命运", "性格", "转变")


def edge_source(legacy_name: str) -> Path:
    """边缘人内容已合并为单文件，保留旧目录作为回退"""
    if EDGE_GUIDE.exists():
        return EDGE_GUIDE
    return EDGE_DIR / legacy_name


def parse_edge_bonds() -> list[dict[str, Any]]:
    path = edge_source("1.1 边缘人羁绊.md")
    text = path.read_text(encoding="utf-8")
    items: list[dict[str, Any]] = []
    current = ""
    for line in text.splitlines():
        if line.startswith("## "):
            current = line[3:].strip()
            continue
        if current not in EDGE_CATEGORIES:
            continue
        match = re.match(r"^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|$", line)
        if not match:
            continue
        roll, name, description = match.groups()
        items.append(
            {
                "id": f"edgeBond.{current}.{name}",
                "kind": "bond",
                "category": current,
                "roll": int(roll),
                "name": name,
                "description": description.strip(),
                "expansion": EDGE_EXPANSION,
            }
        )
    return items


def parse_karma_tags() -> list[dict[str, Any]]:
    path = edge_source("3.1 业力标签.md")
    text = path.read_text(encoding="utf-8")
    items: list[dict[str, Any]] = []
    current = ""
    for line in text.splitlines():
        if line.startswith("## "):
            current = ""
            continue
        if line.startswith("### "):
            current = line[4:].strip()
            continue
        if current not in EDGE_CATEGORIES:
            continue
        match = re.match(r"^-\s*\*\*(.+?)\*\*[：:]\s*(.+)$", line)
        if not match:
            match = re.match(r"^([^：:\s]{1,4})[：:]\s*(.+)$", line)
        if not match:
            continue
        name, description = match.groups()
        items.append(
            {
                "id": f"karma.{current}.{name}",
                "kind": "karmaTag",
                "category": current,
                "name": name,
                "description": description.strip(),
                "expansion": EDGE_EXPANSION,
            }
        )
    return items


def main() -> None:
    wb = openpyxl.load_workbook(XLSX, data_only=True)

    martial = parse_martial(wb)
    spells = parse_spells(wb)
    imprints = parse_imprints(wb)
    specialties = parse_specialties(wb)
    ultimates = parse_ultimates(wb)
    actions, styles = parse_styles(wb)
    bonds = parse_bonds()
    edge_bonds = parse_edge_bonds()
    karma_tags = parse_karma_tags()

    write_json("martial-arts.json", {"kind": "martial", "items": martial})
    write_json("spells.json", {"kind": "spell", "items": spells})
    write_json("imprints.json", {"kind": "imprint", "items": imprints})
    write_json("specialties.json", {"kind": "specialty", "items": specialties})
    write_json("ultimates.json", {"kind": "ultimate", "items": ultimates})
    write_json("style-actions.json", {"kind": "styleAction", "items": actions, "styles": styles})
    write_json("bonds.json", {"kind": "bond", "items": bonds})
    write_json("edge.json", {"bonds": edge_bonds, "karmaTags": karma_tags})
    write_json("expansions.json", {"items": EXPANSIONS})
    write_json("rules-meta.json", RULES_META)

    print("\ncounts:")
    for label, items in (
        ("martial", martial),
        ("spell", spells),
        ("imprint", imprints),
        ("specialty", specialties),
        ("ultimate", ultimates),
        ("styleAction", actions),
        ("style", styles),
        ("bond", bonds),
        ("edgeBond", edge_bonds),
        ("karmaTag", karma_tags),
    ):
        print(f"  {label}: {len(items)}")


if __name__ == "__main__":
    main()
