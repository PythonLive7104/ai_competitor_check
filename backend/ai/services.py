from __future__ import annotations

import json
import logging

from django.conf import settings

from competitors.change_detection import (
    detect_feature_signals,
    detect_pricing_signals,
    diff_summary,
)

logger = logging.getLogger(__name__)

TEMPLATES = {
    "weekly": "weekly_summary",
    "change": "change_analysis",
    "strategy": "strategic_brief",
}


def _paragraph(text: str) -> dict:
    return {"type": "paragraph", "content": [{"type": "text", "text": text}]}


def _heading(level: int, text: str) -> dict:
    return {
        "type": "heading",
        "attrs": {"level": level},
        "content": [{"type": "text", "text": text}],
    }


def _bullet(items: list[str]) -> dict:
    lis = []
    for item in items:
        lis.append(
            {
                "type": "listItem",
                "content": [{"type": "paragraph", "content": [{"type": "text", "text": item}]}],
            }
        )
    return {"type": "bulletList", "content": lis}


def _tone_prefix(tone: str) -> str:
    if tone == "executive":
        return "High-level view: focus on implications and decisions."
    if tone == "analytical":
        return "Evidence-led notes: separate observation from inference."
    return "Professional briefing suitable for stakeholder circulation."


def build_report_document(
    *,
    competitor_name: str,
    snapshot_text: str,
    previous_snapshot_text: str | None,
    report_type: str,
    tone: str,
    use_openai: bool = True,
) -> tuple[dict, bool]:
    template = TEMPLATES.get(report_type, "weekly")
    snapshot_excerpt = snapshot_text[:12_000]
    prev_excerpt = (previous_snapshot_text or "")[:12_000]
    pricing = detect_pricing_signals(snapshot_excerpt)
    features = detect_feature_signals(snapshot_excerpt)
    changes = diff_summary(prev_excerpt, snapshot_excerpt)

    tone_line = _tone_prefix(tone)
    rt_label = {"weekly": "Weekly summary", "change": "Change analysis", "strategy": "Strategic brief"}.get(
        report_type,
        "Competitor brief",
    )

    sections: list[dict] = [
        _heading(1, f"{competitor_name} — {rt_label}"),
        _paragraph(tone_line),
        _heading(2, "1. Summary"),
        _paragraph(
            f"{competitor_name}’s public homepage copy highlights positioning themes present in "
            f"the latest capture. Treat this as directional intelligence until corroborated with additional sources."
        ),
        _heading(2, "2. Key changes"),
        _bullet([c[:500] for c in changes]),
        _heading(2, "3. Messaging (vs prior snapshot)"),
        _paragraph(
            "Line-level differences above reflect copy changes between captures. "
            "Narrative drift often shows up in hero claims, category framing, and CTA language."
        ),
        _heading(2, "4. New features & launches (heuristic)"),
        _bullet(features or ["No strong feature-launch phrases detected in this capture."]),
        _heading(2, "5. Pricing updates (keyword detection)"),
        _bullet(pricing or ["No obvious price/plan tokens detected in this capture."]),
        _heading(2, "6. Strategic insights"),
        _bullet(
            [
                "Map their stated outcomes to your differentiation — look for gaps they leave unclaimed.",
                "If messaging shifted materially, validate whether it reflects packaging, ICP motion, or a campaign pulse.",
            ]
        ),
        _heading(2, "7. Recommended actions"),
        _bullet(
            [
                "Capture a second source (pricing page, docs, changelog) on the next refresh.",
                "Route findings to GTM with a one-page battlecard update if messaging moved.",
            ]
        ),
    ]

    if template == "strategic_brief":
        sections.insert(
            4,
            _paragraph(
                "Strategic lens: prioritize category narrative, buyer promises, and proof points over incidental copy."
            ),
        )

    api_key = getattr(settings, "OPENAI_API_KEY", None) if use_openai else None
    if isinstance(api_key, str):
        api_key = api_key.strip() or None
    model = getattr(settings, "OPENAI_MODEL", "gpt-4o-mini")
    if not api_key:
        logger.info(
            "OpenAI skipped (no OPENAI_API_KEY in environment); using heuristic report for competitor=%s",
            competitor_name,
        )
    else:
        try:
            doc = _openai_report(
                api_key=api_key,
                model=model,
                competitor_name=competitor_name,
                snapshot_excerpt=snapshot_excerpt,
                prev_excerpt=prev_excerpt,
                report_type=report_type,
                tone=tone,
            )
            logger.info("OpenAI report generated for competitor=%s model=%s", competitor_name, model)
            return doc, True
        except Exception:
            logger.exception(
                "OpenAI report failed for competitor=%s; falling back to heuristic doc",
                competitor_name,
            )

    return {"type": "doc", "content": sections}, False


def _openai_request_headers(api_key: str) -> dict:
    headers = {
        "Authorization": f"Bearer {api_key.strip()}",
        "Content-Type": "application/json",
    }
    org = getattr(settings, "OPENAI_ORG_ID", None)
    if org:
        headers["OpenAI-Organization"] = org
    return headers


def _openai_chat_completion_text(
    *,
    api_key: str,
    model: str,
    system: str,
    user: str,
    temperature: float = 0.35,
    timeout: int = 120,
    json_mode: bool = True,
) -> str:
    import urllib.error
    import urllib.request

    body: dict = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    payload = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers=_openai_request_headers(api_key),
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        logger.warning("OpenAI HTTP %s: %s", e.code, detail[:1500])
        raise
    return data["choices"][0]["message"]["content"]


def build_company_coach_advice(
    *,
    company_label: str,
    company_site_text: str,
    competitor_context: str,
) -> dict:
    """
    LLM JSON advice: positioning vs competitors. Requires valid OPENAI in caller.
    """
    api_key = getattr(settings, "OPENAI_API_KEY", None)
    if isinstance(api_key, str):
        api_key = api_key.strip() or None
    if not api_key:
        raise ValueError("OpenAI API key not configured")

    model = getattr(settings, "OPENAI_MODEL", "gpt-4o-mini")
    ours = company_site_text[:14_000]
    ctx = competitor_context[:18_000]

    system = (
        "You are an experienced GTM and positioning advisor for B2B/SaaS and consumer products. "
        "Compare the user's company site copy against competitor messaging in the context block. "
        'Respond with JSON only: {"headline": string, "summary": string, '
        '"positioning_tips": string[], "differentiation_ideas": string[], '
        '"competitive_watchouts": string[], "next_actions": string[]}. '
        "Use short, actionable bullet strings; no markdown inside strings."
    )
    user_msg = (
        f"Company / site label: {company_label}\n\n"
        f"=== Our homepage / marketing text (plain) ===\n{ours}\n\n"
        f"=== Tracked competitors (names + scraped homepage excerpts) ===\n{ctx or '(none yet)'}\n"
    )
    raw = _openai_chat_completion_text(
        api_key=api_key,
        model=model,
        system=system,
        user=user_msg,
        temperature=0.4,
        json_mode=True,
    )
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("Company coach non-JSON (first 500 chars): %s", raw[:500])
        raise


def _openai_report(
    *,
    api_key: str,
    model: str,
    competitor_name: str,
    snapshot_excerpt: str,
    prev_excerpt: str,
    report_type: str,
    tone: str,
) -> dict:
    system = (
        "You are a senior competitive intelligence analyst. "
        'Respond with JSON only: {"executive_summary": string, "key_changes": string[], '
        '"messaging": string, "features": string[], "pricing": string[], '
        '"insights": string[], "actions": string[]}. '
        "Be concise; bullets are short clauses."
    )
    user = (
        f"Competitor: {competitor_name}\n"
        f"Report type: {report_type}\n"
        f"Tone guidance: {tone}\n"
        f"Current snapshot text:\n{snapshot_excerpt}\n\n"
        f"Previous snapshot text (may be empty):\n{prev_excerpt}\n"
    )
    text = _openai_chat_completion_text(
        api_key=api_key,
        model=model,
        system=system,
        user=user,
        temperature=0.35,
        json_mode=True,
    )
    try:
        payload_out = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("OpenAI returned non-JSON content (first 400 chars): %s", text[:400])
        raise
    content: list[dict] = [
        _heading(1, f"{competitor_name} — AI-generated brief"),
        _heading(2, "Summary"),
        _paragraph(payload_out.get("executive_summary", "")),
        _heading(2, "Key changes"),
        _bullet(payload_out.get("key_changes") or ["—"]),
        _heading(2, "Messaging & positioning"),
        _paragraph(payload_out.get("messaging", "")),
        _heading(2, "Product / feature signals"),
        _bullet(payload_out.get("features") or ["—"]),
        _heading(2, "Pricing signals"),
        _bullet(payload_out.get("pricing") or ["—"]),
        _heading(2, "Strategic insights"),
        _bullet(payload_out.get("insights") or ["—"]),
        _heading(2, "Recommended actions"),
        _bullet(payload_out.get("actions") or ["—"]),
    ]
    return {"type": "doc", "content": content}


def build_positioning_comparison_document(
    *,
    api_key: str,
    model: str,
    competitor_name: str,
    competitor_snapshot_text: str,
    company_label: str,
    company_site_text: str,
) -> dict:
    """
    TipTap doc comparing the user's site copy to one competitor's latest snapshot.
    """
    comp_ex = (competitor_snapshot_text or "").strip()[:12_000]
    ours = (company_site_text or "").strip()[:12_000]
    system = (
        "You are a senior competitive positioning strategist. "
        "You will compare OUR company's public homepage/marketing text with ONE competitor's captured homepage text. "
        'Respond with JSON only: {"executive_summary": string, '
        '"their_positioning": string, "our_positioning": string, '
        '"comparison_points": string[], "opportunities_for_us": string[], '
        '"watchouts": string[], "recommended_actions": string[]}. '
        "comparison_points: short parallel observations (e.g. audience, category, proof, pricing tone). "
        "Be specific to the excerpts; do not invent products not hinted in the text. "
        "No markdown inside strings."
    )
    user = (
        f"Competitor name: {competitor_name}\n"
        f"Our company label: {company_label}\n\n"
        f"=== Competitor homepage capture (plain text) ===\n{comp_ex or '(empty)'}\n\n"
        f"=== Our homepage / marketing text (plain) ===\n{ours or '(empty)'}\n"
    )
    text = _openai_chat_completion_text(
        api_key=api_key,
        model=model,
        system=system,
        user=user,
        temperature=0.35,
        json_mode=True,
    )
    try:
        payload_out = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Comparison report non-JSON (first 400 chars): %s", text[:400])
        raise

    comp_short = competitor_name.strip() or "Competitor"
    content: list[dict] = [
        _heading(1, f"{comp_short} vs our site — AI positioning comparison"),
        _heading(2, "Executive summary"),
        _paragraph(payload_out.get("executive_summary", "")),
        _heading(2, "Their positioning (from capture)"),
        _paragraph(payload_out.get("their_positioning", "")),
        _heading(2, "Our positioning (from our site)"),
        _paragraph(payload_out.get("our_positioning", "")),
        _heading(2, "Head-to-head themes"),
        _bullet(payload_out.get("comparison_points") or ["—"]),
        _heading(2, "Opportunities for us"),
        _bullet(payload_out.get("opportunities_for_us") or ["—"]),
        _heading(2, "Competitive watchouts"),
        _bullet(payload_out.get("watchouts") or ["—"]),
        _heading(2, "Recommended actions"),
        _bullet(payload_out.get("recommended_actions") or ["—"]),
    ]
    return {"type": "doc", "content": content}
