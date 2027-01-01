"""The sounds a text needs."""

from ..audio import audio_name
from ..base import BRACE_RE
from .base import SLOW_RATE, VOICES


def audio(voice_key, text, jobs, slow=True):
    voice = VOICES[voice_key]
    name = audio_name(voice, text, "+0%")
    jobs.append((name, voice, text, "+0%"))
    if not slow:
        return name
    sname = audio_name(voice, text, SLOW_RATE)
    jobs.append((sname, voice, text, SLOW_RATE))
    return name, sname


def segments(text, voice_key, jobs, chips=None):
    """Note text with {English} spans -> [{t}, {en, audio}]. `chips`: the words of a bit of several, or None."""
    segs, last = [], 0
    for m in BRACE_RE.finditer(text):
        if m.start() > last:
            segs.append({"t": text[last:m.start()]})
        words = chips(m.group(1)) if chips else None
        segs.append({"en": m.group(1), "audio": audio(voice_key, m.group(1), jobs, slow=False), **({"words": words} if words else {})})
        last = m.end()
    if last < len(text):
        segs.append({"t": text[last:]})
    return segs
