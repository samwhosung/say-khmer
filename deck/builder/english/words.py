"""What every word means: the lexicon, a phrase's own glosses, the chips under it."""

from collections import Counter, defaultdict

from .numbers import NUMBER_GLOSS, price_in_words
from .text import NUMBER_RE, key_of, match, number_gloss, read_gloss, split_numbers, words_of
from .base import BRACE_RE, KHMER_RE, ROOT, check_km, norm_en


def load_lexicon(E):
    """lexicon.tsv → {key: {roman, gloss, where}}. `roman` is the word as it's shown."""
    lex = {}
    for n, line in enumerate((ROOT / "lexicon.tsv").read_text().splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        where = f"lexicon.tsv:{n}"
        parts = [x.strip() for x in line.split("\t")]
        if len(parts) != 2 or not all(parts):
            E.err(where, f"needs English<TAB>Khmer, got {line!r}")
            continue
        en, km = parts
        key = key_of(en)
        if KHMER_RE.search(en) or not key:
            E.err(where, f"the first column is English: {en!r}")
        check_km(E, where, km, "the meaning")
        if key in lex:
            E.err(where, f"{en} is already in line {lex[key]['where'].split(':')[1]} (a meaning for one phrase goes in its gloss:)")
            continue
        lex[key] = {"roman": en, "gloss": km, "where": where}
    return lex


class Glosses:
    """The meanings a phrase gives its own words (gloss:), used up in the order they come."""

    def __init__(self, E, where, raw):
        self.of, self.shown, self.used = defaultdict(list), {}, Counter()
        try:
            for en, key, km in read_gloss(raw) if raw else []:
                check_km(E, where, km, f"gloss for {en!r}")
                self.of[key].append(km)
                self.shown[key] = en
        except ValueError as e:
            E.err(where, f"gloss: write \"no = អត់ | get = ហៅ\": {e}")

    def take(self, key):
        own = self.of[key]
        self.used[key] += 1
        return own[min(self.used[key], len(own)) - 1]

    def check(self, E, where):
        for key, own in self.of.items():
            if not self.used[key]:
                E.err(where, f"gloss: {self.shown[key]!r} isn't in the phrase")
            elif len(own) > 1 and len(own) != self.used[key]:
                E.err(where, f"gloss: {len(own)} meanings for {self.shown[key]!r}, which comes {self.used[key]} times")


_entries = {}


def entries_of(lex):
    """The lexicon's own words. A word that only another phrase's gloss: explains (`own`, added while the phrases are cut)
    isn't an entry: here it may mean something else. So the first look at a lexicon holds for the whole build."""
    if id(lex) not in _entries:
        _entries[id(lex)] = (lex, frozenset(k for k, v in lex.items() if not v.get("own")))
    return _entries[id(lex)][1]


def chips_of(E, where, text, lex, glosses, parts=None):
    """The words of a text for the app: [{km: the lexicon's key, r: the word as shown, g: its meaning here}].
    parts: (from, to) spans no entry may cross. Words only a gloss: explains join `lex` marked `own`, so they get a sound."""
    out = []
    ws = words_of(text)
    if parts:
        ends = {b for _, b in parts}
        ws = [w._replace(pause=w.pause or any(w.end <= e and (i + 1 == len(ws) or ws[i + 1].start >= e) for e in ends)) for i, w in enumerate(ws)]
    chips, missing = match(ws, entries_of(lex), glosses.of)
    for w in missing:
        E.err(where, f"word not in lexicon: {w}")
    for c in chips:
        g = glosses.take(c.key) if c.key in glosses.of else None
        if said := price_in_words(c.key):
            g = f"{said} ({g or number_gloss(c.key)})"  # who reads "$3" still has to say it
        if c.key not in lex:
            shown = " ".join(w.text for w in ws[c.at:c.at + c.n]) if NUMBER_RE.match(c.key) else glosses.shown[c.key]
            lex[c.key] = {"roman": shown, "gloss": g or number_gloss(c.key), "where": where, "own": True}
        out.append({"km": c.key, "r": lex[c.key]["roman"], "g": g or lex[c.key]["gloss"], "n": c.n, "at": c.at})
    return out


def add_words(E, items, dialogues, lex):
    """Every phrase, reply and conversation line word by word. A reply or a line that is word for word
    a phrase shows that phrase's meanings (unless it has a gloss: of its own)."""
    by_en = {}
    for it in items:
        where, own = f"{it['file']}:{it['id']}", Glosses(E, f"{it['file']}:{it['id']}", it.get("gloss"))
        it["chips"] = chips_of(E, where, it["en"], lex, own)
        it["toks"] = [(w.key, "") for w in words_of(it["en"])]  # what the order counts: single words
        by_en.setdefault(norm_en(it["en"]), it)
        it["own"] = own
    for it in items:
        where = f"{it['file']}:{it['id']}"
        if it["reply"]:
            same = by_en.get(norm_en(it["reply"][0]))
            own = any(k in f" {key_of(it['reply'][0])} " for k in (f" {k} " for k in it["own"].of))
            it["reply_chips"] = same["chips"] if same and not own else chips_of(E, f"{where} reply", it["reply"][0], lex, it["own"])
        it["own"].check(E, where)
    for d in dialogues:
        for i, ln in enumerate(d["lines"], 1):
            where = f"{d['file']}:{d['id']} line {i}"
            own, same = Glosses(E, where, ln.get("gloss")), by_en.get(norm_en(ln["en"]))
            ln["chips"] = same["chips"] if same and not ln.get("gloss") else chips_of(E, where, ln["en"], lex, own)
            own.check(E, where)
        d["toks"] = [(w.key, "") for ln in d["lines"] for w in words_of(ln["en"])]


def chips_or_none(text, lex, own=None):
    """The words of a text that nobody gives meanings to (a note's bit, a spoken number), or None when the lexicon doesn't
    know one of them: then the text only plays. `own`: {key: meaning} that goes before the lexicon's."""
    own = own or {}
    ws = words_of(split_numbers(text, entries_of(lex)))
    chips, missing = match(ws, entries_of(lex), own)
    if missing or not chips:
        return None
    out = []
    for c in chips:
        g = own.get(c.key) or number_gloss(c.key) or lex[c.key]["gloss"]
        if c.key not in lex:  # as in chips_of: every word that is shown has its sound
            lex[c.key] = {"roman": " ".join(w.text for w in ws[c.at:c.at + c.n]), "gloss": g, "where": "a note", "own": True}
        said = price_in_words(c.key)
        out.append({"km": c.key, "r": lex[c.key]["roman"], "g": f"{said} ({g})" if said else g})
    return out


def add_note_words(items, dialogues, lex):
    """note_chips: the words of each bit inside a note, {the bit: its chips}. A bit that is word for word a phrase has
    that phrase's meanings, and a meaning its own phrase gives a word (gloss:) holds in the note too."""
    by_en = {}
    for it in items:
        by_en.setdefault(norm_en(it["en"]), it["chips"])
    for it in items + dialogues:
        own = {k: v[0] for k, v in it["own"].of.items() if len(v) == 1} if it.get("own") else {}
        it["note_chips"] = {}
        for bit in BRACE_RE.findall(str(it.get("note") or "")):
            if chips := by_en.get(norm_en(bit)) or chips_or_none(bit, lex, own):
                it["note_chips"][bit] = export_chips(chips)


def number_chips(text, lex):
    """A price, a time or a phone number as it's said, word by word (NUMBER_GLOSS: what some of them mean there)."""
    return chips_or_none(text, lex, NUMBER_GLOSS)


def export_chips(chips):
    return [{k: c[k] for k in ("km", "r", "g")} for c in chips]
