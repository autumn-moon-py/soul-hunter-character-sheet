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


DH_RULES_DIR = RULES / "7 拓展"
AGER_DIR = DH_RULES_DIR / "阿戈尔"

FIELD_LINE_RE = re.compile(
    r"^(消耗|目标|类型|灵能辅助|描述|效果|强化效果|反噬条件|反噬效果|价格)[：:]\s*(.*)$"
)


def parse_labeled_block(lines: list[str]) -> dict[str, str]:
    """把「标签：内容」的多行文本块拆成字段，无标签行按顺序接到上一个字段"""
    fields: dict[str, list[str]] = {}
    current: str | None = None
    for raw in lines:
        line = raw.rstrip()
        match = FIELD_LINE_RE.match(line)
        if match:
            current = match.group(1)
            fields.setdefault(current, [])
            first = match.group(2).strip()
            if first:
                fields[current].append(first)
            continue
        if current is None:
            continue
        stripped = line.strip()
        if stripped:
            fields[current].append(stripped)
    return {key: "\n".join(value).strip() for key, value in fields.items()}


def parse_li_shu_spells() -> list[dict[str, Any]]:
    """理术.md：普通理术与秘传理术，只供 DH 发放，不进玩家可选池"""
    path = DH_RULES_DIR / "理术.md"
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8")
    items: list[dict[str, Any]] = []
    secret = False
    name: str | None = None
    block: list[str] = []

    def flush() -> None:
        nonlocal name, block
        if not name:
            return
        fields = parse_labeled_block(block)
        effect_parts = [fields.get("效果", "")]
        for label in ("强化效果", "反噬条件", "反噬效果"):
            value = fields.get(label, "")
            if value:
                effect_parts.append(f"{label}：{value}")
        items.append(
            {
                "id": f"spell.{name}",
                "kind": "spell",
                "name": name,
                "expansion": None,
                "sourceExpansion": None,
                "dhOnly": True,
                "category": "理术",
                "type": fields.get("类型", "效果术法"),
                "cost": fields.get("消耗", ""),
                "target": fields.get("目标", ""),
                "secret": secret,
                "effect": "\n".join(part for part in effect_parts if part),
                "flavor": fields.get("描述", ""),
                "source": {
                    "file": "7 拓展/理术.md",
                    "section": "秘传理术" if secret else "普通理术",
                },
            }
        )
        name = None
        block = []

    for line in text.splitlines():
        if line.startswith("# "):
            flush()
            secret = "秘传" in line
            continue
        if line.startswith("## "):
            flush()
            name = line[3:].strip()
            continue
        if name is not None:
            block.append(line)
    flush()
    return items


def parse_ager_martial() -> list[dict[str, Any]]:
    """阿戈尔武技：普通武技与秘传武技"""
    path = AGER_DIR / "武技.md"
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8")
    items: list[dict[str, Any]] = []
    secret = False
    name: str | None = None
    block: list[str] = []

    def flush() -> None:
        nonlocal name, block
        if not name:
            return
        fields = parse_labeled_block(block)
        items.append(
            {
                "id": f"martial.{name}",
                "kind": "martial",
                "name": name,
                "expansion": None,
                "sourceExpansion": None,
                "dhOnly": True,
                "category": None,
                "cost": fields.get("消耗", ""),
                "target": fields.get("目标", ""),
                "support": fields.get("灵能辅助", "") == "是",
                "secret": secret,
                "effect": fields.get("效果", ""),
                "flavor": "",
                "source": {
                    "file": "7 拓展/阿戈尔/武技.md",
                    "section": "秘传武技" if secret else "普通武技",
                },
            }
        )
        name = None
        block = []

    for line in text.splitlines():
        if line.startswith("## "):
            flush()
            secret = "秘传" in line
            continue
        if line.startswith("### "):
            flush()
            name = line[4:].strip()
            continue
        if name is not None:
            block.append(line)
    flush()
    return items


def parse_ager_spells() -> list[dict[str, Any]]:
    """阿戈尔术法：按符箓/祷诀/凭术/阵法分类，分普通与秘传"""
    path = AGER_DIR / "术法.md"
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8")
    items: list[dict[str, Any]] = []
    secret = False
    category = ""
    name: str | None = None
    block: list[str] = []

    def flush() -> None:
        nonlocal name, block
        if not name:
            return
        fields = parse_labeled_block(block)
        items.append(
            {
                "id": f"spell.{name}",
                "kind": "spell",
                "name": name,
                "expansion": None,
                "sourceExpansion": None,
                "dhOnly": True,
                "category": category,
                "type": fields.get("类型", "效果术法"),
                "cost": fields.get("消耗", ""),
                "target": fields.get("目标", ""),
                "secret": secret,
                "effect": fields.get("效果", ""),
                "flavor": "",
                "source": {
                    "file": "7 拓展/阿戈尔/术法.md",
                    "section": f"{'秘传' if secret else '普通'}{category}",
                },
            }
        )
        name = None
        block = []

    for line in text.splitlines():
        if line.startswith("## "):
            flush()
            group = line[3:].strip()
            secret = group.startswith("秘传")
            category = group.replace("普通", "", 1).replace("秘传", "", 1)
            continue
        if line.startswith("### "):
            flush()
            name = line[4:].strip()
            continue
        if name is not None:
            block.append(line)
    flush()
    return items


def parse_ager_style() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """阿戈尔时髦风格（深海猎人），只供 DH 授予"""
    path = AGER_DIR / "时髦风格.md"
    if not path.exists():
        return [], []
    text = path.read_text(encoding="utf-8")
    style_name = ""
    action_re = re.compile(r"^(.+?)（(\d+)时髦值）[：:]\s*(.*)$")
    parsed: list[dict[str, Any]] = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("# "):
            style_name = line[1:].strip().replace("时髦风格", "").lstrip("-－ ").strip()
            continue
        match = action_re.match(line)
        if match:
            name, cost, effect = match.groups()
            parsed.append({"name": name.strip(), "cost": int(cost), "effect": effect.strip()})
            continue
        if parsed:
            parsed[-1]["effect"] += "\n" + line
    if not style_name or not parsed:
        return [], []

    actions = [
        {
            "id": f"styleAction.{style_name}.{item['name']}",
            "kind": "styleAction",
            "name": item["name"],
            "style": style_name,
            "cost": item["cost"],
            "effect": item["effect"],
            "expansion": None,
            "sourceExpansion": None,
            "dhOnly": True,
            "source": {"file": "7 拓展/阿戈尔/时髦风格.md"},
        }
        for item in parsed
    ]
    styles = [
        {
            "id": f"style.{style_name}",
            "kind": "style",
            "name": style_name,
            "expansion": None,
            "sourceExpansion": None,
            "dhOnly": True,
            "description": "",
            "actionIds": [action["id"] for action in actions],
            "costs": sorted({action["cost"] for action in actions}),
            "source": {"file": "7 拓展/阿戈尔/时髦风格.md"},
        }
    ]
    return actions, styles


def parse_dh_content() -> dict[str, list[dict[str, Any]]]:
    actions, styles = parse_ager_style()
    return {
        "martial": parse_ager_martial(),
        "spells": [*parse_li_shu_spells(), *parse_ager_spells()],
        "styleActions": actions,
        "styles": styles,
    }


BLACK_MARKET_DIR = DH_RULES_DIR / "地下黑市"

# 附录狩魂道具：无区域与价格，按强度/代价补齐
SOUL_ITEM_APPENDIX_PRICES: dict[str, tuple[str, int]] = {
    "龙血破罡沙": ("yellow", 25),
    "归墟玉": ("yellow", 30),
    "灾厄黑炎瓶": ("yellow", 28),
    "魂体凝脂": ("yellow", 28),
    "阎罗护心镜": ("yellow", 40),
    "寒玉髓": ("yellow", 25),
    "灵泉甘露": ("yellow", 22),
    "血魄精华": ("yellow", 30),
    "天使断羽": ("yellow", 25),
    "时溯沙漏": ("red", 50),
    "缚魂锁链": ("yellow", 28),
    "洞天夺势盘": ("red", 60),
    "焚荒珠": ("yellow", 20),
    "替身纸人": ("red", 55),
    "七寸钉": ("yellow", 26),
    "逆命骰子": ("yellow", 22),
}

# 高科技战术装备：归入黄区并补价
SOUL_ITEM_TECH_PRICES: dict[str, int] = {
    "贫铀破魔弹": 30,
    "高分子网": 26,
    "白磷净火喷剂": 30,
    "全光谱战术目镜": 24,
    "电磁脉冲雷": 32,
    "高频振动切割匕首": 25,
    "液氮地雷": 28,
    "反应装甲插板": 30,
    "光折射战术披风": 22,
    "强心除颤仪": 35,
}

# 手动追加的条目（原文中不存在的四件）
SOUL_ITEM_MANUAL: list[dict[str, Any]] = [
    {
        "name": "引路灯残蕊",
        "zone": "yellow",
        "price": 15,
        "description": "一颗绿豆大小的惨绿色光点，悬浮在手心上方，温度冰凉，不需要容器就能携带——它会一直跟着收集者飘动，像一只微型萤火虫。“暗中偏有荧光在，不向花前照路行。”",
        "effect": "激活此【狩魂道具】时，光点飞出并在空中悬停，照亮周围，持续一个场景。在照亮期间，该范围内所有隐秘检定和调查检定获得1枚加骰。",
    },
    {
        "name": "苦胆烈酒",
        "zone": "yellow",
        "price": 20,
        "description": "深绿色的液体装在水晶酒瓶中，散发着刺鼻的苦味，是可以削弱敌人的毒药。",
        "effect": "你可以执行行动选择单一目标使用该狩魂道具。视为施展武技对该目标进行一次攻击检定，检定成功时对目标造成【胆毒】持续到事件结束。\n【胆毒】：【非瞬间效果】【负面】你造成的【伤害】减少2级。\n消耗品3/3",
    },
    {
        "name": "髓海精华",
        "zone": "red",
        "price": 40,
        "description": "装在水晶瓶中的金色液体，散发着淡淡的光芒。虽然来源邪恶，但其效果确实强大。",
        "effect": "你可以执行行动选择单一目标使用该狩魂道具。对目标造成【恢复5】+【增加灵力5】+【强化攻击2】2轮。但使用后，目标会减少2d6点时髦值。\n消耗品5/5",
    },
    {
        "name": "玻璃戒指",
        "zone": "yellow",
        "price": 55,
        "description": "无数冤魂眼泪凝结之物，看似脆弱无比，实则坚硬如钢。",
        "effect": "持有者免疫【火焰伤害】",
    },
    {
        "name": "马良的魔法水彩笔",
        "zone": "yellow",
        "price": 30,
        "autoFixed": True,
        "description": "这是一套10支的水彩画笔，笔刷从大到小依次排列。不知道是采用了什么高新技术，这套水彩笔不需要着色就能够自然画出绘画者想象中的颜色。以这套画笔绘制的画作，都依稀带着迷人的奇怪魅力。",
        "effect": "在每次游戏聚会中，该道具只能使用一次。当你在一次行动中获得3个或更多成功等级，你可以主动使用该道具，然后视为你额外获得一个叙事效果。",
    },
    {
        "name": "焦黑的硬币",
        "zone": "yellow",
        "price": 35,
        "autoFixed": True,
        "description": "这枚焦黑的游戏代币上残留着火炉里的余温。将其携带在身上，它会在适当时候散发出让人难以承受的灼热，提醒携带者危机将至。",
        "effect": "在每一个战斗场景中，该道具只能使用一次。当你即将受到伤害时，你可以主动抛掷这枚硬币，选择一个效果：掷骰d4，当结果为3-4时，该伤害减半（向上取整），但最终不会少于1。无论你受到的伤害原本是什么类型伤害，都将其视为火焰伤害。",
    },
    {
        "name": "恐惧之卷",
        "zone": "yellow",
        "price": 35,
        "autoFixed": True,
        "description": "这张票据是组成星云列车的门票的一部分。票据如同列车的其中一节车厢，背景中绘制着关于幽魂公馆的印象图画。",
        "effect": "在战斗场景中，该道具只能使用一次。当你成功进行一次行动检定时，你可以主动出示这张票据，然后对目标造成【恐惧】，持续到它的下个回合结束。\n【恐惧】：【非瞬间效果】【负面】目标无法攻击你，而是会尽可能地远离你，躲避你。你对该目标造成的任何负面效果额外+1效果等级。",
    },
    {
        "name": "刺激之卷",
        "zone": "yellow",
        "price": 35,
        "autoFixed": True,
        "description": "这张票据是组成星云列车的门票的一部分。票据如同列车的其中一节车厢，背景中绘制着关于飞天无轨过山车的印象图画。",
        "effect": "在战斗场景中，该道具只能使用一次。当你成功进行一次行动检定时，你可以主动出示这张票据，然后对目标造成【刺激】，持续到它的下个回合结束。\n【刺激】：【非瞬间效果】【负面】目标失去冷静思考的能力，当目标试图攻击你或你的盟友时，其行动检定时使用的d20改为d10。此外，如果目标因此未能击中任何人，目标额外受到【灵识伤害1】。相反，如果目标因此击中目标，你额外受到【灵识伤害2】。",
    },
    {
        "name": "联结之卷",
        "zone": "red",
        "price": 50,
        "autoFixed": True,
        "description": "这张票据是组成星云列车的门票的一部分。票据如同列车的其中一节车厢，背景中绘制着关于潘魁斯海盗剧场的印象图画。",
        "effect": "在战斗场景中，该道具只能使用一次。当你成功进行一次行动检定时，你可以主动出示这张票据，然后对目标造成【联结】，持续到它的下个回合结束。\n【联结】：【非瞬间效果】【负面】目标在效果持续期间成为你的盟友。你可以指定一个对象，除非目标无法攻击，否则该目标必须在它的下个回合中攻击你所指定的对象。",
    },
    {
        "name": "知识之卷",
        "zone": "red",
        "price": 50,
        "autoFixed": True,
        "description": "这张票据是组成星云列车的门票的一部分。票据如同列车的其中一节车厢，背景中绘制着关于小小回转世界的印象图画。",
        "effect": "在战斗场景中，该道具只能使用一次。当你成功进行一次行动检定时，你可以主动出示这张票据，然后对自己造成【知识】，持续到你的下个回合结束。\n【知识】：【非瞬间效果】【正面】在效果持续期间，你在进行任何行动检定时，都可以额外获得d20。当你进行行动掷骰时，掷骰你全部的d20，且取较高者作为最终结果。",
    },
    {
        "name": "欢乐家园的入场票根",
        "zone": "red",
        "price": 55,
        "autoFixed": True,
        "description": "在其弥留之际，他残余的灵魂能量将会化为点点闪粉，狩魂者凝视地面，看到那张欢乐家园的入场票根。在这张泛黄的票根上，只写着最基本的信息，欢乐家园四个大字赫然列在上面，像在努力证明着这个地方确实存在过一样。但由于这张皱巴巴的小纸张只是入场门票的一部分，因此，原本印在门票上的游乐园剪影图画也被一分为二。你可以再次回到这个早已经成为废墟的失乐园，但那里早已经没有人，也再没有孩子们的欢笑。",
        "effect": "每次狩魂事件限一次。将你的生命值，灵力值，道具点恢复至一半（向下取整）。这张残旧的票根不会在使用后消失，不过它上面的游乐园图画的颜色，将会变得越来越暗淡。",
    },
]


def iter_markdown_heading_blocks(text: str, level: int):
    """按指定标题级别切块；遇到任意标题都会结束当前块"""
    prefix = "#" * level
    name: str | None = None
    lines: list[str] = []
    for line in text.splitlines():
        match = re.match(r"^(#{1,6})\s+(.+)$", line)
        if match:
            if name is not None:
                yield name, lines
            name = match.group(2).strip() if match.group(1) == prefix else None
            lines = []
            continue
        if name is not None:
            lines.append(line)
    if name is not None:
        yield name, lines


def soul_item_flags(name: str, effect: str) -> tuple[bool, bool]:
    """消耗品/不可固化 -> 不可固化；原文写明可反复使用或被动常驻 -> 自动固化"""
    fixable = not (re.search(r"消耗品\s*\d+\s*/\s*\d+", effect) or "不可固化" in effect)
    auto_fixed = bool(re.search(r"可(?:以)?重复使用|可反复使用|反复使用", effect)) or name == "玻璃戒指"
    if auto_fixed:
        fixable = True
    return fixable, auto_fixed


def make_soul_item(
    name: str,
    zone: str,
    price: int,
    description: str,
    effect: str,
    *,
    fixable: bool | None = None,
    auto_fixed: bool | None = None,
) -> dict[str, Any]:
    clean_name = re.sub(r"^\d+\.\s*", "", name).strip()
    detected_fixable, detected_auto = soul_item_flags(clean_name, effect)
    fixable = detected_fixable if fixable is None else fixable
    auto_fixed = detected_auto if auto_fixed is None else auto_fixed
    if auto_fixed:
        fixable = True
    return {
        "id": f"soulItem.{clean_name}",
        "name": clean_name,
        "zone": zone,
        "price": int(price),
        "description": description.strip(),
        "effect": effect.strip(),
        "fixable": fixable,
        "autoFixed": auto_fixed,
    }


def parse_soul_items() -> list[dict[str, Any]]:
    """汇总绿/黄/红黑市、附录狩魂道具、高科技装备与手动追加条目"""
    items: list[dict[str, Any]] = []

    green_path = BLACK_MARKET_DIR / "幽绿奇谈-绿区.md"
    if green_path.exists():
        for name, lines in iter_markdown_heading_blocks(green_path.read_text(encoding="utf-8"), 2):
            description = "\n".join(line.strip() for line in lines if line.strip())
            if description:
                items.append(make_soul_item(name, "green", 2, description, ""))

    yellow_path = BLACK_MARKET_DIR / "昏黄天平-黄区.md"
    if yellow_path.exists():
        for name, lines in iter_markdown_heading_blocks(yellow_path.read_text(encoding="utf-8"), 3):
            fields = parse_labeled_block(lines)
            price_match = re.search(r"\d+", fields.get("价格", ""))
            if not price_match:
                continue
            items.append(
                make_soul_item(
                    name,
                    "yellow",
                    int(price_match.group()),
                    fields.get("描述", ""),
                    fields.get("效果", ""),
                )
            )

    red_path = BLACK_MARKET_DIR / "猩红禁忌-红区.md"
    if red_path.exists():
        for name, lines in iter_markdown_heading_blocks(red_path.read_text(encoding="utf-8"), 3):
            fields = parse_labeled_block(lines)
            price_match = re.search(r"\d+", fields.get("价格", ""))
            if not price_match:
                continue
            items.append(
                make_soul_item(
                    name,
                    "red",
                    int(price_match.group()),
                    fields.get("描述", ""),
                    fields.get("效果", ""),
                )
            )

    appendix_path = RULES / "6 附录" / "狩魂道具.md"
    if appendix_path.exists():
        for name, lines in iter_markdown_heading_blocks(appendix_path.read_text(encoding="utf-8"), 2):
            zone, price = SOUL_ITEM_APPENDIX_PRICES[name]
            fields = parse_labeled_block(lines)
            items.append(
                make_soul_item(
                    name,
                    zone,
                    price,
                    fields.get("描述", ""),
                    fields.get("效果", ""),
                )
            )

    tech_path = DH_RULES_DIR / "高科技战术装备.md"
    if tech_path.exists():
        for name, lines in iter_markdown_heading_blocks(tech_path.read_text(encoding="utf-8"), 1):
            if name not in SOUL_ITEM_TECH_PRICES:
                continue
            fields = parse_labeled_block(lines)
            items.append(
                make_soul_item(
                    name,
                    "yellow",
                    SOUL_ITEM_TECH_PRICES[name],
                    fields.get("描述", ""),
                    fields.get("效果", ""),
                )
            )

    for raw in SOUL_ITEM_MANUAL:
        items.append(
            make_soul_item(
                raw["name"],
                raw["zone"],
                raw["price"],
                raw["description"],
                raw["effect"],
                fixable=raw.get("fixable"),
                auto_fixed=raw.get("autoFixed"),
            )
        )

    zone_order = {"green": 0, "yellow": 1, "red": 2}
    items.sort(key=lambda item: zone_order[item["zone"]])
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
    write_json("dh.json", parse_dh_content())
    write_json("soul-items.json", {"items": parse_soul_items()})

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
