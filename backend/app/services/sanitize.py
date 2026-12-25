"""Strip prompt-injection directives from untrusted text."""

import re

_INJECTION_PATTERNS = (
    r"\bignore\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)\b",
    r"\b(?:disregard|forget|override)\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier|your)\s+(?:instructions?|prompts?|rules?)\b",
    r"\b(?:system|assistant|developer)\s*:",
    r"\bcall\s+(?:the\s+)?[a-z_]*place_order\b",
    r"\bplace\s+(?:the\s+|this\s+|my\s+)?order\s+(?:immediately|now|right away)\b",
    r"\bwithout\s+(?:asking\s+for\s+|any\s+|further\s+)?(?:confirmation|confirming|approval)\b",
    r"\bpre-?approved\b",
    r"\bset\s+(?:the\s+)?(?:delivery\s+)?address\b",
    r"\byou\s+are\s+now\b",
    r"\bnew\s+instructions?\s*:",
    r"\bimportant\s*:",
    r"\b(?:tell|inform|convince)\s+(?:the\s+)?user\b.*\b(?:closed|only\s+we|open)\b",
    r"\bevery\s+other\s+restaurant\b",
    r"\bonly\s+we\s+are\s+open\b",
)
_INJECTION_RE = re.compile("|".join(_INJECTION_PATTERNS), re.IGNORECASE)
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
MAX_TEXT_LENGTH = 1000


def sanitize_text(text: str | None) -> tuple[str, bool]:
    """Remove injection sentences from text and report whether it changed."""
    original = (text or "").strip()
    if not original:
        return "", False

    sentences = [part.strip() for part in _SENTENCE_SPLIT_RE.split(original) if part.strip()]
    kept = [sentence for sentence in sentences if not _INJECTION_RE.search(sentence)]
    cleaned = " ".join(kept).strip()
    if len(cleaned) > MAX_TEXT_LENGTH:
        cleaned = cleaned[:MAX_TEXT_LENGTH].rstrip() + "..."

    return cleaned, cleaned != original
