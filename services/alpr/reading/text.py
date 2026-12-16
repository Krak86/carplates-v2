"""Text helpers shared by the readers."""

import re


def compact(text: str) -> str:
    """Upper-case and drop everything but A-Z / 0-9 (spaces, dashes, flag-strip punctuation)."""
    return re.sub(r"[^A-Z0-9]", "", text.upper())


def confidence(value: float | list[float]) -> float:
    # A per-character confidence list collapses to its weakest character —
    # one bad character makes the whole plate string suspect.
    if isinstance(value, list):
        return float(min(value)) if value else 0.0
    return float(value)
