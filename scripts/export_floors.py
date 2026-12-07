#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
遗迹图书馆 (ReliqLibrary) 迎书楼数据导出脚本 —— **CLI 备用工具（2026-12 降级）**

⚠️ 口径权威已迁移到前端 TS 引擎：`frontend/src/features/turris/export/`
   - 页面上的「导出」按钮（单馆员 / 单楼层 / 词典 / 全量 zip）全部走 TS 版；
   - 体例权威 = `librarian.ts`（`## I 书页名` / `### 分区：` / `①条目`）+ `floor.ts` + `terms.ts` + `fields.ts`；
   - 本脚本**不再保证**与页面产物同构，只保留给「无浏览器 / 批量离线归档」场景（直接读 library.db）。
   改了 TS 侧体例请同步这里，或直接把本脚本当作历史留档。

已知与本版差异（TS 已修，Python 未跟）：
   - 「系统特性」行：TS 已拆成「形态属性 / 绽放EGO / 扭曲的自我」三行并改读 forms[i].attributes；
     Python 仍读 systemData.attributes（2026-11 下沉前的孤儿源），会导出过期属性。
   - TS 支持术语词典 / 字段词典导出与 zip 打包，Python 没有。

原功能说明（保留）：
支持下述能力，仅供 CLI 使用：
- 多形态 (forms) 及其独立被动/机制/系统数据（兼容多种键名与分组结构）
- 多形态被动 variants：passives[i].shared / passives[i].variants[j]，与 forms[0..N-1] 对齐
  （口径同 shared/src/index.ts → passiveForForm：shared 或形态 1 用本体，第 N 形态取 variants[N-2]）
- 物理/失衡抗性、重量、SHM【望】(hope)、全卡区、宿主关联
- 特殊机制 / 书页机制自带 emoji（与词条渲染一致，emoji 是机制标记，不属于名字）
- 楼层下的异常实体：书页 (pages) 与 EGO 卡牌 (egoCards，含卡牌自带 egoPassive)
- 未知非空字段自动兜底输出，防止新功能字段被静默遗漏
- --inspect 模式：快速查看指定馆员的 sheet JSON 结构，定位多形态字段与被动 variants
"""

import argparse
import json
import re
import sqlite3
from pathlib import Path

# 风味文本记号（与 shared/src/marks.ts 同源：字形改了这里要跟着改）
FLAVOR_MARK = "'''"
FLAVOR_BLOCK_OPEN = "/*"
FLAVOR_BLOCK_CLOSE = "*/"
# 染色参数段：开记号后的 {#hex}（同 marks.ts 的 FLAVOR_COLOR_RE）
FLAVOR_COLOR_RE = re.compile(r"\{#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}")

# 预设色板色名（与 shared/src/marks.ts 的 FLAVOR_PRESET_COLORS 同源；hex 大小写不敏感）
FLAVOR_COLOR_NAMES = {
    "#c00000": "血红",
    "#ffd700": "金黄",
    "#ffc0cb": "粉色",
    "#f5f5f5": "灰白",
    "#007fff": "蔚蓝",
    "#9400d3": "紫罗兰",
}


def _color_label(match_or_hex) -> str:
    """{#hex} 参数段（match 对象或整段字符串）→ 【色名】；非预设色用 hex 原值标注。"""
    if hasattr(match_or_hex, "group"):
        hex_val = match_or_hex.group(1)  # 正则捕获组 = 纯 hex（不含花括号/井号）
        hex_with_hash = "#" + hex_val
    else:
        hex_with_hash = match_or_hex
    key = hex_with_hash.lower()
    return f"【{FLAVOR_COLOR_NAMES.get(key, hex_with_hash)}】"


def flavor_color_to_markdown(inner: str) -> str:
    """风味内容开头（或每段记号后）的 {#hex} 转为【色名】标注，保留颜色信息。
    只吃第一个参数段（与前端 parseFlavorColor 同口径）；未命中原样返回。"""
    m = FLAVOR_COLOR_RE.match(inner)
    if not m:
        return inner
    return _color_label(m) + inner[m.end():]


def strip_flavor(text: str) -> str:
    """把风味文本记号从正文中剥掉，保留内容本身。

    导出 Markdown 是给人读的纯文本，''' 与 /* */ 是渲染器语法，
    露出来只会干扰阅读。整段包裹形态剥两端记号；行内混排按成对记号剥除；
    未闭合等异常情况原样保留（宁可见到记号，也不猜）。
    染色参数 {#hex} **不剥**——转为【色名】标注保留颜色信息（2026-11 需求变更）。
    """
    if not text:
        return text
    s = text.strip()
    text = s
    # 整段短风味：'''…'''（内部不再含记号才剥）；{#hex} 转色名标注
    if s.startswith(FLAVOR_MARK) and s.endswith(FLAVOR_MARK) and len(s) >= 2 * len(FLAVOR_MARK):
        inner = s[len(FLAVOR_MARK):-len(FLAVOR_MARK)]
        if FLAVOR_MARK not in inner:
            return flavor_color_to_markdown(inner)
    # 整段长风味：/* … */；参数段同上
    if s.startswith(FLAVOR_BLOCK_OPEN) and s.endswith(FLAVOR_BLOCK_CLOSE):
        inner = s[len(FLAVOR_BLOCK_OPEN):-len(FLAVOR_BLOCK_CLOSE)].strip()
        if FLAVOR_BLOCK_OPEN not in inner and FLAVOR_BLOCK_CLOSE not in inner:
            return flavor_color_to_markdown(inner).strip()
    # 行内混排：逐对剥记号 + 记号后的第一个参数段（与前端 tokenize 逐段消费同口径）。
    # 剩余奇数记号 = 未闭合，原样保留。
    result = text

    def strip_pairs(s: str, mark: str, close: str | None) -> str:
        out = []
        i = 0
        while True:
            j = s.find(mark, i)
            if j < 0:
                out.append(s[i:])
                break
            if close is None:  # 短风味：开闭同形
                k = s.find(mark, j + len(mark))
            else:
                k = s.find(close, j + len(mark))
                if k >= 0:
                    k = k  # 闭合下标，取 close 长度
            if k < 0:
                out.append(s[i:])  # 未闭合：原样保留
                break
            end = k + (len(mark) if close is None else len(close))
            inner = s[j + len(mark):k]
            if FLAVOR_COLOR_RE.match(inner):
                inner = flavor_color_to_markdown(inner)
            out.append(s[i:j])
            out.append(inner)
            i = end
        return "".join(out)

    result = strip_pairs(result, FLAVOR_MARK, None)
    result = strip_pairs(result, FLAVOR_BLOCK_OPEN, FLAVOR_BLOCK_CLOSE)
    # 行内混排：剥「紧跟开记号后」的第一个参数段（与前端 parseFlavorColor 同口径），
    # 正文里出现的 {#xxx} 是内容不是语法，原样保留。
    for mark in (FLAVOR_MARK, FLAVOR_BLOCK_OPEN):
        idx = result.find(mark)
        while idx >= 0:
            rest = result[idx + len(mark):]
            m = FLAVOR_COLOR_RE.match(rest)
            if m:
                result = result[:idx + len(mark)] + m.group(0) + '' + result[idx + len(mark) + m.end():]
                break
            idx = result.find(mark, idx + len(mark))
    return result


KNOWN_SHEET_KEYS = {
    "battleSystem", "romanNum", "name", "factions", "faction",
    "passives", "mechanisms", "forms", "systemData",
    "hp", "stagger", "sanity", "speedMin", "speedMax", "weight", "summonCapacity", "resist", "cards",
    "passiveGroups", "passiveTabs", "formPassives", "passivesByForm",
    "mechanismGroups", "mechanismTabs", "formMechanisms", "mechanismsByForm",
}

KNOWN_FORM_KEYS = {
    "name", "title", "label", "hp", "stagger", "sanity",
    "speedMin", "speedMax", "weight", "summonCapacity", "resist", "attributes", "cards",
    "systemData", "passives", "mechanisms",
    "formPassives", "extraPassives", "passiveList", "abilities", "skills",
    "formMechanisms", "extraMechanisms", "mechanismList",
}

PASSIVE_CANDIDATE_KEYS = (
    "passives", "formPassives", "extraPassives", "passiveList", "abilities", "skills"
)

# 异常实体 sheet（anomaly_entities.sheet）：pages = 书页，egoCards = EGO 卡牌
ANOMALY_SHEET_KEYS = {"pages", "egoCards"}

PAGE_KNOWN_KEYS = {"name", "cost", "effect", "desc", "text", "mechanisms"}

MECHANISM_CANDIDATE_KEYS = (
    "mechanisms", "formMechanisms", "extraMechanisms", "mechanismList"
)


def safe_json(text, default):
    if not text or not isinstance(text, str):
        return default
    try:
        return json.loads(text)
    except Exception:
        return default


def sanitize_filename(name: str) -> str:
    return re.sub(r'[\\/:*?"<>|]+', "_", name).strip()


def format_multiline(text: str, indent: str = "  ") -> str:
    if not text:
        return ""
    lines = [ln.rstrip() for ln in str(text).strip().splitlines()]
    if len(lines) <= 1:
        return lines[0] if lines else ""
    return lines[0] + "\n" + "\n".join(f"{indent}{ln}" for ln in lines[1:] if ln)


def format_resist(resist: dict) -> str:
    if not isinstance(resist, dict):
        return ""
    parts = []
    phys = resist.get("physic") or {}
    chaos = resist.get("chaos") or {}
    if phys:
        parts.append(
            f"物理(斩:{phys.get('slash', '-')} / 突:{phys.get('pierce', '-')} / 打:{phys.get('strike', '-')})"
        )
    if chaos:
        parts.append(
            f"失衡(斩:{chaos.get('slash', '-')} / 突:{chaos.get('pierce', '-')} / 打:{chaos.get('strike', '-')})"
        )
    return " | ".join(parts)


DICE_SPECIAL_MAX = 2


def dice_specials(d: dict) -> list:
    """特殊骰子列表（口径同 TS 的 diceSpecials）：specials 优先，否则折 legacy specialType。

    2026-12 QOL #17：一颗骰子可挂多个特殊骰子（不可摧毁 + 重复投掷），
    旧数据只有 specialType 时折成单元素。
    """
    out = []
    for sp in d.get("specials") or []:
        if not isinstance(sp, dict):
            continue
        name = (sp.get("name") or "").strip()
        if not name:
            continue
        param = sp.get("param")
        param = "" if param is None else str(param).strip()
        out.append({"name": name, "param": param})
        if len(out) >= DICE_SPECIAL_MAX:
            break
    if out:
        return out
    legacy = (d.get("specialType") or "").strip()
    return [{"name": legacy, "param": ""}] if legacy else []


def dice_special_label(sp: dict) -> str:
    """`多重攻击×3` / `不可摧毁`（无参数只出名字）。"""
    name = (sp.get("name") or "").strip()
    param = sp.get("param")
    param = "" if param is None else str(param).strip()
    return f"{name}×{param}" if name and param else name


def format_dice(dice_list: list) -> str:
    if not dice_list:
        return ""
    formatted = []
    for d in dice_list:
        if not isinstance(d, dict):
            continue
        base_type = (d.get("baseType") or "").strip()
        specials = [dice_special_label(sp) for sp in dice_specials(d)]
        rmin = d.get("rangeMin")
        rmax = d.get("rangeMax")
        effects = [e.strip() for e in (d.get("effects") or []) if isinstance(e, str) and e.strip()]

        if not base_type and not specials and rmin is None and rmax is None and not effects:
            continue

        parts = [p for p in [base_type, *specials] if p]
        dtype = "/".join(parts) if parts else "未标注类型"
        if rmin is not None or rmax is not None:
            rmin_s = "?" if rmin is None else str(rmin)
            rmax_s = "?" if rmax is None else str(rmax)
            head = f"[{dtype} {rmin_s}-{rmax_s}]"
        else:
            head = f"[{dtype}]"

        eff_str = " ".join(effects)
        formatted.append(f"{head} {eff_str}".strip())
    return " | ".join(formatted)


def format_card(card: dict) -> str:
    prefix = (card.get("prefix") or "").strip()
    name = (card.get("name") or "未命名卡牌").strip()
    full_name = name if (not prefix or name.startswith(prefix)) else f"{prefix}{name}"

    cost = card.get("cost")
    cost_str = f"{cost}费" if cost is not None and cost != "" else "无费"
    ctype = (card.get("type") or "").strip()
    tags = [t.strip() for t in (card.get("tags") or []) if isinstance(t, str) and t.strip()]
    meta = " ".join([x for x in [ctype, " ".join(tags)] if x])

    effects = [e.strip() for e in (card.get("effects") or []) if isinstance(e, str) and e.strip()]
    # 风味行（整行纯风味）从效果列表抽出，导出为卡牌条目末尾的「风味」附注（口径同卡面脚注区）
    rules = []
    flavors = []
    for e in effects:
        s = e
        is_whole_flavor = False
        if s.startswith(FLAVOR_MARK):
            end = s.find(FLAVOR_MARK, len(FLAVOR_MARK))
            if end >= 0 and end + len(FLAVOR_MARK) == len(s) and "\n" not in s[len(FLAVOR_MARK):end]:
                is_whole_flavor = True
        elif s.startswith(FLAVOR_BLOCK_OPEN):
            end = s.rfind(FLAVOR_BLOCK_CLOSE)
            if end >= 0 and end + len(FLAVOR_BLOCK_CLOSE) == len(s):
                is_whole_flavor = True
        (flavors if is_whole_flavor else rules).append(e)
    # 卡牌效果里可能自带换行（多段效果 / 风味块），续行要缩进，否则 Markdown 列表会被截断
    eff_str = format_multiline("；".join(strip_flavor(x) for x in rules))

    hope = card.get("hope")
    hope_str = ""
    if isinstance(hope, dict) and any(hope.get(k) not in (None, "", 0) for k in ("count", "cost", "effect")):
        h_count = hope.get("count", "-")
        h_cost = hope.get("cost", "-")
        h_eff = hope.get("effect", "-")
        hope_str = f" 【望: 上限{h_count} | 消耗:{h_cost} | 效果:{h_eff}】"

    dice_str = format_dice(card.get("dice") or [])
    line = f"- **{full_name}** ({cost_str} / {meta}): {eff_str}{hope_str}"
    if dice_str:
        line += f" || 骰子: {dice_str}"
    # 风味附注：缩进子列表项；多行风味块保留换行并二次缩进
    for fv in flavors:
        inner = strip_flavor(fv).strip()
        if not inner:
            continue
        if "\n" in inner:
            body = format_multiline(inner, indent="      ")
            line += f"\n  - 🗨️ *{body}*"
        else:
            line += f"\n  - 🗨️ *{inner}*"
    return line


def normalize_passive_item(p) -> dict | None:
    """兼容多种被动条目结构：dict(name/title + effect/desc/text + shared/variants) 或纯字符串"""
    if isinstance(p, str) and p.strip():
        return {"name": "被动", "effect": p.strip(), "formTag": "", "shared": False, "variants": []}
    if not isinstance(p, dict):
        return None
    name = (p.get("name") or p.get("title") or "").strip()
    effect = strip_flavor((p.get("effect") or p.get("desc") or p.get("description") or p.get("text") or "")).strip()
    if not name and not effect:
        return None
    form_tag = p.get("formName") or p.get("form") or p.get("formIndex")
    tag_str = f" [形态:{form_tag}]" if form_tag not in (None, "") else ""

    variants = []
    raw_variants = p.get("variants")
    if isinstance(raw_variants, list):
        for v in raw_variants:
            if isinstance(v, dict):
                variants.append({
                    "name": (v.get("name") or "").strip(),
                    "effect": strip_flavor((v.get("effect") or v.get("desc") or v.get("text") or "")).strip(),
                })
            elif isinstance(v, str) and v.strip():
                variants.append({"name": "", "effect": v.strip()})

    return {
        "name": name or "未命名被动",
        "effect": effect,
        "formTag": tag_str,
        "shared": bool(p.get("shared")),
        "variants": variants,
    }


def resolve_passive_for_form(item, form_idx: int) -> dict | None:
    """按 shared / variants 语义取第 form_idx 个形态（0 基）的被动能力。

    与 shared/src/index.ts 中 passiveForForm 的口径一致：
      - shared=True 或 form_idx==0 → 使用本体 name/effect（形态 1 始终是本体）；
      - 否则取 variants[form_idx-1]（variants 与 forms[1..] 一一对应）；
      - variants 缺项时回退本体，并标记 origin=fallback 以便导出时提示。
    """
    norm = normalize_passive_item(item)
    if not norm:
        return None
    if norm["shared"] or form_idx <= 0:
        return {
            "name": norm["name"],
            "effect": norm["effect"],
            "shared": norm["shared"],
            "formTag": norm["formTag"],
            "origin": "shared" if norm["shared"] else "base",
            "variants": norm["variants"],
        }
    if form_idx - 1 < len(norm["variants"]):
        v = norm["variants"][form_idx - 1]
        return {
            "name": v["name"] or norm["name"],
            "effect": v["effect"] if v["effect"] else norm["effect"],
            "shared": False,
            "formTag": "",
            "origin": "variant",
            "variants": norm["variants"],
        }
    return {
        "name": norm["name"],
        "effect": norm["effect"],
        "shared": False,
        "formTag": "",
        "origin": "fallback",
        "variants": norm["variants"],
    }


def render_passives(
    lines: list,
    passives,
    heading: str = "### 被动能力",
    form_idx: int = 0,
    form_total: int = 1,
    form_names: list | None = None,
    show_variants: bool = False,
):
    """渲染一套被动能力。form_idx 决定取本体还是该形态的 variant。"""
    if not passives:
        return
    # 若 passives 是按形态名/索引分块的 dict，如 {"幼年": [...], "高尚的品格": [...]}
    if isinstance(passives, dict):
        for group_key, group_val in passives.items():
            render_passives(
                lines, group_val, heading=f"{heading}（{group_key}）",
                form_idx=form_idx, form_total=form_total, form_names=form_names,
                show_variants=show_variants,
            )
        return

    if not isinstance(passives, list):
        return

    valid = []
    nested_groups = []
    for item in passives:
        # 兼容分组结构：[{"name": "形态2", "passives": [...]}] 或 [{"formName": "...", "items": [...]}]
        if isinstance(item, dict) and any(isinstance(item.get(k), list) for k in ("passives", "items", "list")):
            gname = item.get("formName") or item.get("name") or item.get("title") or "分组"
            glist = item.get("passives") or item.get("items") or item.get("list")
            nested_groups.append((gname, glist))
            continue
        norm = resolve_passive_for_form(item, form_idx)
        if norm:
            valid.append(norm)

    if valid:
        lines.append(heading)
        for p in valid:
            tags = []
            if p.get("shared"):
                tags.append("共享·全形态")
            elif p["origin"] == "variant":
                src = form_names[form_idx] if form_names and form_idx < len(form_names) else ""
                tags.append(f"形态变体{('（' + src + '）') if src else ''}")
            elif p["origin"] == "fallback" and form_total > 1:
                tags.append("未单独定义·沿用默认")
            tag_str = f" [{ ' / '.join(tags) }]" if tags else ""
            peff = format_multiline(p["effect"])
            lines.append(f"- **{p['name']}**{tag_str}{p['formTag']}: {peff}".rstrip())

            if show_variants and p["shared"]:
                continue
            if show_variants and p["variants"]:
                for vi, v in enumerate(p["variants"], start=2):
                    vname = v["name"] or p["name"]
                    src = form_names[vi - 1] if form_names and vi - 1 < len(form_names) else f"形态 {vi}"
                    veff = format_multiline(v["effect"])
                    lines.append(f"  - 形态 {vi}（{src}）**{vname}**: {veff}".rstrip())

    for gname, glist in nested_groups:
        render_passives(
            lines, glist, heading=f"{heading}（{gname}）",
            form_idx=form_idx, form_total=form_total, form_names=form_names,
            show_variants=show_variants,
        )


def format_mechanism(m: dict, cont_indent: str = "  ") -> str:
    """单条特殊机制（含 emoji 图标）。emoji 与词条渲染一致，是机制自带的标记，不是名字的一部分。"""
    mname = (m.get("name") or "未命名机制").strip()
    mtype = (m.get("type") or "").strip()
    mstack = str(m.get("stack") or "").strip()
    emoji = (m.get("emoji") or "").strip()
    mdesc = format_multiline(strip_flavor(m.get("desc") or m.get("effect") or ""), indent=cont_indent)
    tag_parts = [x for x in [mtype, f"层数:{mstack}" if mstack else ""] if x]
    tag_str = f" ({' / '.join(tag_parts)})" if tag_parts else ""
    label = f"{emoji} **{mname}**" if emoji else f"**{mname}**"
    return f"- {label}{tag_str}: {mdesc}".rstrip()


def render_mechanisms(lines: list, mechanisms, heading: str = "### 特殊机制"):
    if not mechanisms:
        return
    if isinstance(mechanisms, dict):
        for group_key, group_val in mechanisms.items():
            render_mechanisms(lines, group_val, heading=f"{heading}（{group_key}）")
        return
    if not isinstance(mechanisms, list):
        return

    valid = [m for m in mechanisms if isinstance(m, dict) and (m.get("name") or m.get("desc") or m.get("effect"))]
    if not valid:
        return
    lines.append(heading)
    for m in valid:
        lines.append(format_mechanism(m))


def entry_has_content(d: dict, fields: tuple) -> bool:
    """条目是否有实际内容（全空占位行不入导出，如 name/效果/骰子/被动全空的 EGO 卡）。"""
    for k in fields:
        v = d.get(k)
        if isinstance(v, str) and v.strip():
            return True
        if isinstance(v, (list, dict)) and v:
            return True
    return False


def ego_card_has_content(card: dict) -> bool:
    """EGO 卡是否值得导出：名字/效果/骰子/标签，或自带被动里任一有内容。"""
    if entry_has_content(card, ("name", "effects", "dice", "tags")):
        return True
    ep = card.get("egoPassive")
    return isinstance(ep, dict) and entry_has_content(ep, ("name", "effect"))


def format_anomaly_page(page: dict) -> list:
    """异常实体的「书页」：名称 / 费用（可为 正面Ⅰ 之类的档位串）/ 效果 / 该书页附带的机制。"""
    name = (page.get("name") or "未命名书页").strip()
    cost = page.get("cost")
    cost_str = f"{cost}" if cost not in (None, "") else "无费"
    eff = format_multiline(strip_flavor(page.get("effect") or page.get("desc") or page.get("text") or ""))
    head = f"- **{name}** ({cost_str})"
    out = [f"{head}: {eff}".rstrip() if eff else head]

    for m in (page.get("mechanisms") or []):
        if isinstance(m, dict) and (m.get("name") or m.get("desc") or m.get("effect")):
            out.append("  " + format_mechanism(m, cont_indent="    "))

    extras = {
        k: v for k, v in page.items()
        if k not in PAGE_KNOWN_KEYS and v not in (None, "", [], {})
    }
    for k, v in extras.items():
        out.append(f"  - **`{k}`**: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}")
    return out


def format_ego_card(card: dict) -> list:
    """异常实体的 EGO 卡牌：主体复用 format_card，另附 egoPassive（卡牌自带被动）。"""
    out = [format_card(card)]
    passive = card.get("egoPassive")
    if isinstance(passive, dict) and (passive.get("name") or passive.get("effect")):
        pname = (passive.get("name") or "未命名被动").strip()
        peff = format_multiline(strip_flavor(passive.get("effect") or ""), indent="    ")
        out.append(f"  - **EGO 被动 · {pname}**: {peff}".rstrip())
    return out


def render_anomaly_entity(entity: sqlite3.Row) -> str:
    """单个异常实体：书页 + EGO 卡牌。"""
    code = (entity["code"] or "").strip()
    name = (entity["name"] or "未命名实体").strip()
    lines = [f"### {' '.join(x for x in (code, name) if x)}"]

    sheet = safe_json(entity["sheet"], {})
    if not isinstance(sheet, dict) or not sheet:
        lines.append("- *(无书页数据)*")
        return "\n".join(lines)

    pages = [
        p for p in (sheet.get("pages") or [])
        if isinstance(p, dict) and entry_has_content(p, ("name", "effect", "desc", "text", "mechanisms"))
    ]
    if pages:
        lines.append("#### 书页")
        for p in pages:
            lines.extend(format_anomaly_page(p))

    ego_cards = [
        c for c in (sheet.get("egoCards") or [])
        if isinstance(c, dict) and ego_card_has_content(c)
    ]
    if ego_cards:
        lines.append("#### EGO 卡牌")
        for c in ego_cards:
            lines.extend(format_ego_card(c))

    extras = {
        k: v for k, v in sheet.items()
        if k not in ANOMALY_SHEET_KEYS and v not in (None, "", [], {})
    }
    if extras:
        lines.append("#### 扩展字段（自动兜底）")
        for k, v in extras.items():
            lines.append(f"- **`{k}`**: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}")
    return "\n".join(lines)


def collect_from_keys(container: dict, keys: tuple) -> list:
    items = []
    for k in keys:
        val = container.get(k)
        if isinstance(val, list):
            items.extend(val)
        elif isinstance(val, dict) and val:
            items.append({"name": k, "items": list(val.values()) if all(isinstance(v, dict) for v in val.values()) else val})
    return items


def render_unknown_fields(lines: list, container: dict, known_keys: set, heading: str):
    """兜底输出所有未知且非空的字段，避免漏提取"""
    extras = {}
    for k, v in container.items():
        if k in known_keys:
            continue
        if v in (None, "", [], {}):
            continue
        extras[k] = v
    if not extras:
        return
    lines.append(heading)
    for k, v in extras.items():
        if isinstance(v, list) and all(isinstance(x, dict) and ("effect" in x or "desc" in x) for x in v):
            render_passives(lines, v, heading=f"##### 未归类列表字段: `{k}`", show_variants=True)
        else:
            snippet = json.dumps(v, ensure_ascii=False, separators=(",", ":"))
            lines.append(f"- **`{k}`**: {snippet}")


def render_system_data(sys_data: dict) -> list:
    if not isinstance(sys_data, dict) or not sys_data:
        return []
    out = []
    attrs = [a for a in (sys_data.get("attributes") or []) if a]
    flags = []
    if attrs:
        flags.append(f"属性: {', '.join(attrs)}")
    if sys_data.get("hasEgo"):
        if sys_data.get("egoManifest"):
            flags.append(f"绽放EGO: {sys_data['egoManifest']}")
        if sys_data.get("distortionName"):
            flags.append(f"扭曲: {sys_data['distortionName']}")
    elif sys_data.get("distortionName"):
        flags.append(f"扭曲: {sys_data['distortionName']}")
    if flags:
        out.append("- **系统特性**: " + " | ".join(flags))

    if sys_data.get("hasMind") and isinstance(sys_data.get("mind"), dict):
        mind = sys_data["mind"]
        # 「心 :: xxx」是 systemData.mind 里的一条独立机制（不在 mechanisms[] 里），
        # 自带 emoji 与格式，按机制条目单列输出，不再塞进「系统特性」那一行里压平换行
        mname = (mind.get("name") or "").strip() or "心"
        emoji = (mind.get("emoji") or "").strip()
        label = f"{emoji} **{mname}**" if emoji else f"**{mname}**"
        meff = format_multiline(strip_flavor(mind.get("effect") or ""), indent="  ")
        out.append(f"- {label}: {meff}".rstrip() if meff else f"- {label}")

    if sys_data.get("hasSanity"):
        s_min = sys_data.get("sanityMin", -45)
        s_max = sys_data.get("sanityMax", 45)
        p_type = sys_data.get("panicType", "")
        out.append(f"- **理智槽** ({s_min} ~ {s_max}) | 恐慌类型: {p_type or '无'}")
        if sys_data.get("sanityGainCond"):
            out.append(f"  - 理智增加: {sys_data['sanityGainCond']}")
        if sys_data.get("sanityLossCond"):
            out.append(f"  - 理智减少: {sys_data['sanityLossCond']}")
        if sys_data.get("panicLow"):
            out.append(f"  - 士气低落: {sys_data['panicLow'].replace(chr(10), ' / ')}")
        if sys_data.get("panicPanic"):
            out.append(f"  - 陷入恐慌: {sys_data['panicPanic'].replace(chr(10), ' / ')}")
    return out


def render_librarian(row: sqlite3.Row, id_to_name: dict) -> str:
    lines = []
    name = (row["name"] or "未命名").strip()
    title = (row["title"] or "").strip()
    header = f"## {name} — {title}" if title else f"## {name}"
    lines.append(header)

    meta_parts = []
    if row["affiliation"]:
        meta_parts.append(f"**归属/阵营**: {row['affiliation']}")
    if row["role"]:
        meta_parts.append(f"**身份**: {row['role']}")
    if row["status"]:
        meta_parts.append(f"**状态**: {row['status']}")
    if row["rarity"]:
        meta_parts.append(f"**稀有度**: {row['rarity']}")
    if row["stars"]:
        meta_parts.append(f"**星级**: {row['stars']}")
    # 二级单位（QOL #15）：衍生物/附加单位，不占楼层编号；只有它们参与「召唤物容量」与继承表达
    is_secondary = bool((row["rarity"] or "").strip()) or row["hostLibrarianId"] is not None
    if is_secondary:
        meta_parts.append("**单位层级**: 二级单位")
    if row["hostLibrarianId"]:
        host_name = id_to_name.get(row["hostLibrarianId"], f"ID:{row['hostLibrarianId']}")
        meta_parts.append(f"**关联宿主**: {host_name}")
    if meta_parts:
        lines.append("- " + " | ".join(meta_parts))

    if row["description"]:
        lines.append(f"- **简介**: {row['description'].strip()}")

    sheet = safe_json(row["sheet"], {})
    if not isinstance(sheet, dict) or not sheet:
        lines.append("- *(无 sheet 战斗数据)*")
        return "\n".join(lines)

    # 形态列表（先解析：被动能力需按形态投影，forms[0] 即默认形态）
    raw_forms = sheet.get("forms")
    if not isinstance(raw_forms, list) or not raw_forms:
        raw_forms = [{
            "name": "默认形态",
            "hp": sheet.get("hp", 0),
            "stagger": sheet.get("stagger", 0),
            "sanity": sheet.get("sanity", 0),
            "speedMin": sheet.get("speedMin", 0),
            "speedMax": sheet.get("speedMax", 0),
            "weight": sheet.get("weight", "-"),
            "summonCapacity": sheet.get("summonCapacity"),
            "resist": sheet.get("resist") or {},
            "cards": sheet.get("cards") or {},
        }]
    forms = [f for f in raw_forms if isinstance(f, dict)]
    if not forms:
        forms = [{
            "name": "默认形态",
            "hp": sheet.get("hp", 0),
            "stagger": sheet.get("stagger", 0),
            "sanity": sheet.get("sanity", 0),
            "speedMin": sheet.get("speedMin", 0),
            "speedMax": sheet.get("speedMax", 0),
            "weight": sheet.get("weight", "-"),
            "summonCapacity": sheet.get("summonCapacity"),
            "resist": sheet.get("resist") or {},
            "cards": sheet.get("cards") or {},
        }]
    form_names = [
        ((f.get("name") or f.get("title") or f.get("label") or "").strip() or f"形态 {i}")
        for i, f in enumerate(forms, start=1)
    ]
    form_total = len(forms)

    # 系统数据
    lines.extend(render_system_data(sheet.get("systemData") or {}))

    if form_total > 1:
        lines.append(f"- **形态数**: {form_total}（" + " / ".join(form_names) + "）")
        lines.append("  - 被动能力按形态投影：`shared` 全形态共用；其余第 N 形态取 `variants[N-2]`，详见各形态小节。")

    # 被动能力：单形态直接在此展开；多形态在各形态小节内逐套展开
    if form_total <= 1:
        render_passives(
            lines, sheet.get("passives"), heading="### 被动能力",
            form_idx=0, form_total=form_total, form_names=form_names,
        )
    # 旧结构兜底：顶层按形态分组的被动字段，按默认形态渲染并附带全部 variants
    for gkey in ("passiveGroups", "passiveTabs", "formPassives", "passivesByForm"):
        if sheet.get(gkey):
            render_passives(
                lines, sheet[gkey], heading=f"### 被动能力（{gkey}）",
                form_idx=0, form_total=form_total, form_names=form_names, show_variants=True,
            )

    # 顶层 sheet.mechanisms 是 migrate:forms 前的老存储（活数据在 forms[i].mechanisms）。
    # 只有全部形态都没有机制时才输出顶层（老数据兜底），避免双轨僵尸区块。
    any_form_mech = any(
        isinstance(f, dict) and isinstance(f.get("mechanisms"), list) and f["mechanisms"]
        for f in forms
    )
    if not any_form_mech:
        render_mechanisms(lines, sheet.get("mechanisms"), heading="### 特殊机制")
    for gkey in ("mechanismGroups", "mechanismTabs", "formMechanisms", "mechanismsByForm"):
        if sheet.get(gkey):
            render_mechanisms(lines, sheet[gkey], heading=f"### 特殊机制（{gkey}）")

    # 兜底：导出 sheet 顶层未知字段
    render_unknown_fields(lines, sheet, KNOWN_SHEET_KEYS, heading="### 扩展字段（自动兜底）")

    card_sections_order = [
        ("combat", "COMBAT 战斗卡牌"),
        ("special", "SPECIAL 特殊卡牌"),
        ("ego", "EGO 卡牌"),
        ("modules", "MODULES 模组"),
        ("energy", "ENERGY 能量区"),
    ]

    for idx, form in enumerate(forms, start=1):
        form_idx = idx - 1
        fname = form_names[form_idx]
        hp = form.get("hp", 0)
        stagger = form.get("stagger", 0)
        smin = form.get("speedMin", 0)
        smax = form.get("speedMax", 0)
        weight = form.get("weight", "-")
        resist_str = format_resist(form.get("resist") or {})

        if form_total > 1:
            lines.append(f"### 形态 {idx}/{form_total}：{fname}")
        else:
            lines.append(f"### 面板与卡组（{fname}）")
        # 三项全 0 的二级单位 = 同化/侵蚀/超频：不输出 0，口径与前端 floorExport.ts 一致
        inherit_unit = is_secondary and not hp and not stagger and not smin and not smax
        cap = form.get("summonCapacity")
        cap_text = str(int(cap)) if isinstance(cap, (int, float)) and not isinstance(cap, bool) else ""
        if inherit_unit:
            panel_line = f"- **基础面板**: HP: INHERIT | 失衡: — | 速度: — | 重量: {weight}"
        else:
            panel_line = f"- **基础面板**: HP: {hp} | 失衡: {stagger} | 速度: {smin}-{smax} | 重量: {weight}"
        if is_secondary:
            panel_line += f" | 召唤物容量: {cap_text or '—'}"
        if resist_str:
            panel_line += f" | {resist_str}"
        lines.append(panel_line)
        # 形态元素属性（QOL #7 起随形态独立）：只在「与 sheet 级 systemData.attributes 不同」时补一行

        def _attr_key(value):
            if not isinstance(value, list):
                return ""
            items = [str(a).strip() for a in value if str(a).strip() and str(a).strip() != "无"]
            return "/".join(items)

        form_attr_text = _attr_key(form.get("attributes"))
        system_data = sheet.get("systemData") or {}
        sheet_attr_text = _attr_key(system_data.get("attributes")) if isinstance(system_data, dict) else ""
        if form_attr_text and form_attr_text != sheet_attr_text:
            lines.append("- **元素属性**: " + form_attr_text.replace("/", " / "))

        if form.get("systemData"):
            lines.extend(render_system_data(form["systemData"]))

        # 该形态对应的那一套被动能力（shared 共用 / variants 取形态变体）
        if form_total > 1:
            render_passives(
                lines, sheet.get("passives"), heading="#### 被动能力",
                form_idx=form_idx, form_total=form_total, form_names=form_names,
            )

        # 兼容形态内自带的多种被动/机制键名（若有则视为该形态的补充条目）
        form_passives = collect_from_keys(form, PASSIVE_CANDIDATE_KEYS)
        render_passives(
            lines, form_passives, heading="#### 形态自定义被动",
            form_idx=0, form_total=form_total, form_names=form_names, show_variants=True,
        )

        form_mechs = collect_from_keys(form, MECHANISM_CANDIDATE_KEYS)
        render_mechanisms(lines, form_mechs, heading="#### 形态专属机制")

        # 兜底：导出形态内未知字段
        render_unknown_fields(lines, form, KNOWN_FORM_KEYS, heading="#### 形态扩展字段（自动兜底）")

        cards = form.get("cards") or {}
        if isinstance(cards, dict):
            rendered_keys = set()
            for key, label in card_sections_order:
                clist = cards.get(key) or []
                rendered_keys.add(key)
                if clist:
                    lines.append(f"#### {label}")
                    for c in clist:
                        if isinstance(c, dict):
                            lines.append(format_card(c))
            for key, clist in cards.items():
                if key not in rendered_keys and isinstance(clist, list) and clist:
                    lines.append(f"#### {key.upper()} 卡牌")
                    for c in clist:
                        if isinstance(c, dict):
                            lines.append(format_card(c))

    return "\n".join(lines)


def inspect_librarians(cur: sqlite3.Cursor, name_filter: str | None, floors: list | None):
    """自检模式：打印多形态或指定馆员的 sheet 顶层键和每个 form 的键结构"""
    query = """
        SELECT l.id, l.name, f.code AS floor_code, l.sheet
        FROM librarians l
        LEFT JOIN floors f ON l.floorId = f.id
    """
    params = []
    conds = []
    if name_filter:
        conds.append("l.name LIKE ?")
        params.append(f"%{name_filter}%")
    if floors:
        conds.append(f"f.code IN ({','.join('?' for _ in floors)})")
        params.extend(floors)
    if conds:
        query += " WHERE " + " AND ".join(conds)
    query += " ORDER BY l.floorId, l.sortOrder, l.id"

    cur.execute(query, params)
    rows = cur.fetchall()
    for r in rows:
        sheet = safe_json(r["sheet"], {})
        forms = sheet.get("forms") if isinstance(sheet, dict) else []
        if not name_filter and (not isinstance(forms, list) or len(forms) <= 1):
            continue
        print(f"\n=== [{r['floor_code']}] {r['name']} (ID:{r['id']}) ===")
        print("sheet 顶层 keys:", list(sheet.keys()) if isinstance(sheet, dict) else type(sheet))
        if isinstance(forms, list):
            for i, fm in enumerate(forms, 1):
                if isinstance(fm, dict):
                    print(f"  form[{i}] name={fm.get('name')!r} keys={list(fm.keys())}")
        # 被动多形态变体结构：shared / variants（与 forms[1..] 对齐）
        passives = sheet.get("passives") if isinstance(sheet, dict) else None
        if isinstance(passives, list):
            for i, p in enumerate(passives, 1):
                if not isinstance(p, dict):
                    continue
                vs = p.get("variants")
                vs_names = [v.get("name") for v in vs if isinstance(v, dict)] if isinstance(vs, list) else []
                flag = "shared" if p.get("shared") else f"variants={len(vs_names)}"
                print(f"  passive[{i}] {p.get('name')!r} [{flag}]" + (f" -> {vs_names}" if vs_names else ""))
        # 同时检查 core_pages 表里是否有挂在该馆员下的额外记录
        cur.execute("SELECT id, name, passives, mechanics FROM core_pages WHERE ownerId = ?", (r["id"],))
        cps = cur.fetchall()
        if cps:
            print(f"  core_pages 关联记录数: {len(cps)} -> {[dict(c) for c in cps]}")


def main():
    parser = argparse.ArgumentParser(description="从 library.db 完整导出迎书楼楼层与馆员 Markdown")
    parser.add_argument("--db", default="library.db", help="SQLite 数据库路径 (默认: library.db)")
    parser.add_argument("--out", default="export_md", help="输出目录 (默认: export_md)")
    parser.add_argument("--floors", nargs="*", help="仅导出指定楼层代号，如: CT-1 CT-3")
    parser.add_argument("--inspect", action="store_true", help="自检模式：打印多形态馆员的 JSON 字段结构")
    parser.add_argument("--name", default=None, help="配合 --inspect 使用，按名字模糊查询馆员，如: --name 吱咿")
    args = parser.parse_args()

    db_path = Path(args.db)
    if not db_path.exists():
        raise FileNotFoundError(f"找不到数据库文件: {db_path.resolve()}")

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    if args.inspect:
        inspect_librarians(cur, args.name, args.floors)
        conn.close()
        return

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    cur.execute("SELECT id, name FROM librarians")
    id_to_name = {r["id"]: r["name"] for r in cur.fetchall()}

    if args.floors:
        placeholders = ",".join("?" for _ in args.floors)
        cur.execute(
            f"SELECT * FROM floors WHERE code IN ({placeholders}) ORDER BY sortOrder, id",
            args.floors,
        )
    else:
        cur.execute("SELECT * FROM floors ORDER BY sortOrder, id")

    floors = cur.fetchall()
    if not floors:
        print("未找到匹配的楼层。")
        return

    for floor in floors:
        code = (floor["code"] or f"F{floor['id']}").strip()
        name = (floor["name"] or "未命名楼层").strip()
        latin = (floor["latinName"] or "").strip()
        attrs = safe_json(floor["attributes"], []) if "attributes" in floor.keys() else []

        md_lines = [
            f"# {code} {name}" + (f" ({latin})" if latin else ""),
            f"- **战斗系统**: {floor['battleSystem']}",
            f"- **主题**: {floor['theme']}",
            f"- **属性**: {json.dumps(attrs, ensure_ascii=False, separators=(",", ":"))}",
            f"- **简介**: {(floor['description'] or '').strip()}",
            "",
            "---",
            "",
        ]

        cur.execute(
            "SELECT * FROM librarians WHERE floorId = ? ORDER BY sortOrder, id",
            (floor["id"],),
        )
        librarians = cur.fetchall()

        for lib in librarians:
            md_lines.append(render_librarian(lib, id_to_name))
            md_lines.append("")
            md_lines.append("---")
            md_lines.append("")

        cur.execute(
            "SELECT * FROM anomaly_entities WHERE floorId = ? ORDER BY sortOrder, id",
            (floor["id"],),
        )
        entities = cur.fetchall()
        if entities:
            md_lines.append("## 异常实体")
            md_lines.append("")
            for ent in entities:
                md_lines.append(render_anomaly_entity(ent))
                md_lines.append("")
                md_lines.append("---")
                md_lines.append("")

        filename = sanitize_filename(f"{code}_{name}.md")
        target = out_dir / filename
        target.write_text("\n".join(md_lines), encoding="utf-8")
        print(f"已导出: {target} (共 {len(librarians)} 名馆员 / {len(entities)} 个异常实体)")

    conn.close()


if __name__ == "__main__":
    main()