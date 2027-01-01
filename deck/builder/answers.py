"""What a phrase says about its Answer them card: whether it's asked, its line, other right answers, which ones come first."""

import re
from collections import defaultdict

from .base import KHMER_RE
from .cards import reply_card, rests
from .cues import cue_problems

LINE_MAX_WORDS = 10
SAME_ANSWER = 4         # questions for everyone that may have the same answer; one more, and it's an echo
ANSWER_MAX_WORDS = 7
# Lines that don't say who is talking, or about what: nobody can answer "either of you, making plans".
VAGUE_RE = re.compile(r"\beither of you\b|\bmaking plans\b", re.I)


def check_answer_fields(E, where, it, english=True):
    """reply_card:, reply_ctx: and reply_also: on one phrase. `english`: the lines are in English (Say Khmer)."""
    for k in ("reply_card", "reply_ctx", "reply_also"):
        if it.get(k) is not None and not it.get("reply"):
            E.err(where, f"{k}: is about the card where the learner answers; the phrase has no reply")
    if it.get("reply_card") not in (None, True, False):
        E.err(where, f"reply_card must be false (the answer isn't asked) or left out, got {it['reply_card']!r}")
    line = it.get("reply_ctx")
    if line is not None:
        if not isinstance(line, str) or not line.strip():
            E.err(where, f"reply_ctx must be non-empty text, got {line!r}")
        else:
            for problem in cue_problems(line, english=english, most=LINE_MAX_WORDS):
                E.err(where, f"reply_ctx: {problem}")
            if not english and not any(KHMER_RE.match(c) for c in line):
                E.err(where, f"reply_ctx has no Khmer: {line!r}")
    also = it.get("reply_also")
    if also is not None and (not isinstance(also, list) or not all(isinstance(x, str) for x in also)):
        E.err(where, f"reply_also must be a list of note ids, got {also!r}")
        it["reply_also"] = None


def check_also(E, items, by_id, links, adult=lambda it: False):
    """reply_also: names phrases the learner says, and not the answer that is there already."""
    for it in items:
        where = f"{it['file']}:{it['id']}"
        for other in it.get("reply_also") or []:
            if other not in by_id:
                E.err(where, f"reply_also: unknown id {other}")
            elif other == it["id"]:
                E.err(where, "reply_also: lists the note itself")
            elif "S" not in by_id[other]["dir"]:
                E.err(where, f"reply_also: {other} isn't something the learner says (no S)")
            elif other == links.get(it["id"]):
                E.err(where, f"reply_also: {other} is the reply itself")
            elif adult(by_id[other]) and not adult(it):
                E.err(where, f"reply_also: {other} is for adults and this phrase isn't: whoever has those off would see it")


def load_ranks(E, path, by_id):
    """answers.txt: the best questions to start answering with, one id per line → {id: 1, 2, …}."""
    ranks = {}
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines() if path.exists() else [], 1):
        i, where = line.split("#")[0].strip(), f"{path.name}:{n}"
        if not i or i in E.elsewhere:
            continue
        if i not in by_id:
            E.err(where, f"no phrase with id {i}")
        elif i in ranks:
            E.err(where, f"{i} is listed twice")
        elif not reply_card(by_id[i]) or rests(by_id[i]):
            if E.who == "man":  # a woman's deck may have it otherwise: a couple's line changes sides
                E.err(where, f"{i} isn't asked (reply_card: false)" if rests(by_id[i]) else
                      f"{i} has no card where the learner answers (L in dir, and a reply that is theirs to say)")
        else:
            ranks[i] = len(ranks) + 1
    return ranks


def reply_fields(it, ranks):
    """What deck.json's `reply` says about the card, beside the answer."""
    if not reply_card(it):
        return {}
    return {**({"rest": True} if rests(it) else {}), **({"also": list(it["reply_also"])} if it.get("reply_also") else {}),
            **({"rank": ranks[it["id"]]} if it["id"] in ranks else {})}


def warn_answers(E, items, leads, text, count):
    """What makes an answer card weak (khmer/STYLE.md "Which ones are asked"). Warnings only: each is somebody's call.
    `text`: an item's answer as the learner reads it; `count`: how many words it has."""
    same = defaultdict(list)
    for it in items:
        if not reply_card(it) or rests(it):
            continue
        where, answer, lead = f"{it['file']}:{it['id']}", text(it), leads.get(it["id"], {})
        line = lead.get("reply") or lead.get("hear")
        if not it.get("topic"):
            same[re.sub(r"[\W_]+", " ", answer.lower()).strip()].append(it)
        if count(it) > ANSWER_MAX_WORDS:
            E.warn(where, f"long for an answer ({count(it)} words, at most {ANSWER_MAX_WORDS}): {answer!r}")
        if not line:
            E.warn(where, "the learner answers this one and no line says who is talking (ctx: or reply_ctx:)")
        elif VAGUE_RE.search(line):
            E.warn(where, f"the line over the answer card doesn't say who is talking: {line!r} (reply_ctx: a real moment)")
    for answer, its in same.items():
        if len(its) > SAME_ANSWER:
            E.warn(", ".join(f"{i['file']}:{i['id']}" for i in its), f"{len(its)} questions for everyone with the same answer {answer!r}, "
                   f"at most {SAME_ANSWER}: reply_card: false on the weakest")


def asked(items):
    """How many answer cards are asked, and how many rest: for the report."""
    cards = [it for it in items if reply_card(it)]
    rest = sum(rests(it) for it in cards)
    return f"{len(cards) - rest} answers asked, {rest} resting"
