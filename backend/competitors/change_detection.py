"""
Heuristic snapshot comparison: messaging diff, pricing keywords, feature-launch phrases.
Used by AI report fallbacks and the snapshot compare API.
"""

from __future__ import annotations

import re
from difflib import unified_diff


def detect_pricing_signals(text: str, max_lines: int = 400, max_hits: int = 12) -> list[str]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    hits: list[str] = []
    pat = re.compile(
        r"(\$\s?\d+|\d+\s?(?:/mo|/month|per month)|€|£|pricing|plan|plans|tier)",
        re.I,
    )
    for ln in lines[:max_lines]:
        if pat.search(ln) and len(ln) < 220:
            hits.append(ln)
    return hits[:max_hits]


def detect_feature_signals(text: str, max_lines: int = 400, max_hits: int = 12) -> list[str]:
    keys = re.compile(
        r"\b(new|now available|introducing|launch|beta|early access|feature|product)\b",
        re.I,
    )
    lines = [ln.strip() for ln in text.splitlines() if ln.strip() and keys.search(ln)]
    return lines[:max_hits]


def diff_summary(prev: str, curr: str, max_lines: int = 12) -> list[str]:
    """Unified-diff lines (+/-) for report bullets; legacy format."""
    if not prev:
        return ["No prior snapshot supplied — baseline established from current capture."]
    diff = list(
        unified_diff(
            prev.splitlines(),
            curr.splitlines(),
            lineterm="",
            n=0,
        )
    )
    out = [d for d in diff if d.startswith(("+", "-")) and not d.startswith(("+++", "---"))][:max_lines]
    return out or ["No material line-level differences detected in extracted text."]


def messaging_diff_highlight(prev: str, curr: str, max_items: int = 48) -> list[dict]:
    """
    Structured rows for UI: kind 'add' | 'remove' | 'context' (context only for header line when empty).
    """
    prev_s = prev or ""
    curr_s = curr or ""
    if not prev_s.strip():
        return [
            {
                "kind": "context",
                "line": "No baseline snapshot — add an older capture to compare messaging line-by-line.",
            }
        ]
    diff = list(
        unified_diff(
            prev_s.splitlines(),
            curr_s.splitlines(),
            lineterm="",
            n=1,
        )
    )
    rows: list[dict] = []
    for d in diff:
        if d.startswith("+++") or d.startswith("---") or d.startswith("@@"):
            continue
        if d.startswith("+") and not d.startswith("+++"):
            rows.append({"kind": "add", "line": d[1:]})
        elif d.startswith("-") and not d.startswith("---"):
            rows.append({"kind": "remove", "line": d[1:]})
    if not rows:
        return [{"kind": "context", "line": "No line-level differences detected in extracted text."}]
    return rows[:max_items]


def _norm_key(s: str) -> str:
    return " ".join(s.strip().lower().split())


def compare_snapshots(baseline_text: str, current_text: str) -> dict:
    """
    Full change-detection payload for API consumers.
    """
    prev = baseline_text or ""
    curr = current_text or ""

    pricing_prev = detect_pricing_signals(prev)
    pricing_curr = detect_pricing_signals(curr)
    prev_p_set = {_norm_key(x) for x in pricing_prev}
    pricing_new_or_changed = [x for x in pricing_curr if _norm_key(x) not in prev_p_set]

    feat_prev = detect_feature_signals(prev)
    feat_curr = detect_feature_signals(curr)
    prev_blob = prev.lower()
    feature_candidates_new = [x for x in feat_curr if x.lower() not in prev_blob][:12]

    return {
        "messaging_diff": messaging_diff_highlight(prev, curr),
        "pricing_lines_baseline": pricing_prev,
        "pricing_lines_current": pricing_curr,
        "pricing_new_or_changed": pricing_new_or_changed,
        "feature_lines_baseline": feat_prev,
        "feature_lines_current": feat_curr,
        "feature_candidates_new": feature_candidates_new,
        "baseline_char_count": len(prev),
        "current_char_count": len(curr),
    }
