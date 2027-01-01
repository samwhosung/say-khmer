"""Say Khmer's build, from the files to the decks: a tiny course in a folder of its own, built with the real commands.

`Broken` breaks one rule per phrase, runs `build.py --check` once and looks for each complaint. `Live` builds decks
that are fine, and shows that a card people already have can't get lost.
"""

import asyncio
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from builder import answers, around, audio, cues, learner
from builder.base import Errors, load_yaml

DECK = Path(__file__).resolve().parent.parent
# Where the course keeps its files.
PHRASES, MORE, TALKS, LEXICON = "khmer/phrases/01-basics.yaml", "khmer/phrases/02-market.yaml", "khmer/conversations/talk.yaml", ("khmer/lexicon.tsv",)
SHIPPED, SHIPPED_WOMAN, SHIPPED_EN, RETIRED = "khmer/ids/shipped.txt", "khmer/ids/shipped-woman.txt", "english/ids/shipped.txt", "khmer/ids/retired.txt"

# In place of the package that makes the sounds: they say what they'd say.
VOICE = '''
class Communicate:
    def __init__(self, text, voice, rate, pitch):
        self.says = f"{voice} {rate} {pitch} {text}"

    async def save(self, path):
        with open(path, "w") as f:
            f.write(self.says.ljust(2000))
'''


def phrase(id, km, en, **more):
    return {"id": id, "km": km, "en": en, "ctx": "👋 a friend", "dir": "LS", "band": 1, **more}


FINE = [
    phrase("one-dollar", "មួយ ដុល្លារ", "One dollar", dir="S", after="how-much"),
    phrase("hello", "សួស្តី", "Hello", dir="L"),
    phrase("how-much", "ថ្លៃ ប៉ុន្មាន?", "How much is it?", scene="You point at a mango.", reply="មួយ ដុល្លារ | One dollar"),
]
# One line is the learner's own ("you"), so there is a card where they take that part.
TALK = {"id": "dlg-price", "title": "What it costs", "ctx": "🛒 you're at a stall", "band": 1, "lines": [
    {"who": "you", "spk": "m", "km": "ថ្លៃ ប៉ុន្មាន?", "en": "How much is it?"},
    {"who": "the vendor", "spk": "f", "km": "មួយ ដុល្លារ", "en": "One dollar"}]}
CARDS = {"hello:listen", "how-much:listen", "how-much:say", "how-much:reply", "how-much:scene", "one-dollar:say",
         "dlg-price:listen", "dlg-price:turn"}


class Course(unittest.TestCase):
    """A deck/ of its own with the real builder and the real lexicon."""

    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.repo, cls.deck = Path(tmp.name), Path(tmp.name) / "deck"
        for code in ("builder", "tools"):
            shutil.copytree(DECK / code, cls.deck / code, ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copy(DECK / "build.py", cls.deck)
        for name in LEXICON:
            to = cls.deck / name
            to.parent.mkdir(parents=True, exist_ok=True)
            if (DECK / name).is_dir():
                shutil.copytree(DECK / name, to)
            elif (DECK / name).exists():
                shutil.copy(DECK / name, to)

    @classmethod
    def write(cls, path, what):
        """A file of the course: text as it is, anything else as JSON, which is YAML too."""
        path = cls.deck / path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(what if isinstance(what, str) else json.dumps(what, ensure_ascii=False))

    @classmethod
    def build(cls, *args):
        run = subprocess.run([sys.executable, "build.py", *args], cwd=cls.deck, capture_output=True, text=True)
        return run.returncode, run.stdout + run.stderr

    def says(self, out, *parts):
        self.assertTrue(any(all(p in line for p in parts) for line in out.splitlines()), f"no line with {parts} in:\n{out}")


class Broken(Course):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.write(PHRASES, [
            *FINE,
            phrase("hello", "អត់ ទេ", "No"),
            phrase("not-a-word", "ខ្ញុំ ហ្គាហ្គា", "I gaga"),
            phrase("hello-again", "សួស្តី!", "Hi there"),
            phrase("no-question", "មួយ", "One", after="gone"),
            phrase("script", "បី", "Three", note="Say ខ្ញុំ first."),
            phrase("typo", "បួន", "Four", sceen="You count your friends."),
            phrase("en-five", "ប្រាំ", "Five"),
            phrase("mute", "ដប់ ទេ?", "Ten?", gloss={"ទេ": "?"}),
        ])
        cls.write(MORE, "- id: yes-please\n  km: បាទ\n  en: yes\n  ctx: 👋 a friend\n  dir: S\n  band: 1\n")
        cls.write(TALKS, [{**TALK, "lines": TALK["lines"][:1]}])
        cls.code, cls.out = cls.build("--check")

    def test_it_stops(self):
        self.assertEqual(self.code, 1)

    def test_a_word_that_isnt_in_the_lexicon(self):
        self.says(self.out, ":not-a-word: word not in lexicon: ហ្គាហ្គា")
        self.says(self.out, "missing lexicon words: ហ្គាហ្គា")

    def test_an_id_twice(self):
        self.says(self.out, ":hello: duplicate id")

    def test_the_same_khmer_twice(self):
        self.says(self.out, ":hello", ":hello-again", "same Khmer on several cards")

    def test_yaml_reads_yes_as_true(self):
        self.says(self.out, ":yes-please: en parsed as bool True; quote it")

    def test_a_word_that_means_a_question_mark(self):
        self.says(self.out, ":mute: gloss for ទេ says nothing")

    def test_after_a_phrase_that_isnt_there(self):
        self.says(self.out, ":no-question: after: unknown id gone")

    def test_khmer_script_in_a_note(self):
        self.says(self.out, ":script: note has Khmer outside {braces}")

    def test_a_field_with_a_typo(self):
        self.says(self.out, ":typo: unknown keys ['sceen']")

    def test_an_id_of_the_other_course(self):
        self.says(self.out, ":en-five: en- ids belong to the English course")

    def test_a_conversation_of_one_line(self):
        self.says(self.out, ":dlg-price: 1 lines (need 2-5)")


class BrokenLater(Course):
    """What is only looked at once every phrase by itself is right."""

    def check(self, *phrases):
        self.write(PHRASES, [*FINE, *phrases])
        code, out = self.build("--check")
        self.assertEqual(code, 1, out)
        return out

    def test_two_cards_nobody_can_tell_apart(self):
        self.says(self.check(phrase("the-price", "ថ្លៃ ណាស់", "How much is it?", scene="A mango again.")),
                  ":how-much", ":the-price", "two Say cards with the same front, unanswerable")

    def test_a_girlfriend_needs_a_word_about_what_a_woman_gets(self):
        self.says(self.check(phrase("two", "ពីរ", "Two", ctx="❤️ her, teasing")), ":two:", "so say what a woman gets")

    def test_a_file_that_cant_be_read_is_all_it_says(self):
        self.write(MORE, "- id: hello-again\n  km: បាទ\n  en: No sugar: please\n")
        self.addCleanup((self.deck / MORE).unlink)
        out = self.check(phrase("no-question", "មួយ", "One", after="hello-again"))
        self.says(out, f"{MORE}: YAML error: ", "line 3")
        self.says(out, "1 errors")
        self.assertNotIn("no-question", out)

    def test_nor_do_the_files_around_the_phrases_end_in_a_traceback(self):
        for name in ("groups.yaml", "packs.yaml", "patterns.yaml", "families.yaml", "topics.yaml", "emergency.yaml", "sounds.yaml"):
            with self.subTest(name):
                self.write(f"khmer/{name}", "- label: One: two\n")
                out = self.check()
                (self.deck / f"khmer/{name}").unlink()
                self.says(out, f"{name}: YAML error: ", "line 1")
                self.assertNotIn("Traceback", out)

    def test_words_said_to_be_spelled_alike(self):
        self.write("khmer/homographs.txt", "# a comment\nតា ថា\nតា មួយ\nតា ហ្គាហ្គា\n")
        self.addCleanup((self.deck / "khmer/homographs.txt").unlink)
        out = self.check()
        self.says(out, "homographs.txt:3: not spelled the same (any more): តា taa, មួយ muoy")
        self.says(out, "homographs.txt:4: word not in lexicon: ហ្គាហ្គា")
        self.assertNotIn("homographs.txt:2", out)

    def test_a_sets_search_words_are_a_list(self):
        self.write("khmer/packs.yaml", [{"id": "small", "emoji": "🙂", "title": "Small", "blurb": "Small.", "notes": ["hello"], "find": "one,two"}])
        self.addCleanup((self.deck / "khmer/packs.yaml").unlink)
        self.says(self.check(), "packs.yaml#1:small: find: is what people might type", "'one,two'")

    def test_a_phrase_under_no_heading(self):
        self.write("khmer/groups.yaml", {"basics": [{"label": "Money", "notes": "one-dollar how-much"}]})
        self.addCleanup((self.deck / "khmer/groups.yaml").unlink)
        self.says(self.check(), "groups.yaml:basics: under no heading: hello (add it to the notes: of one heading of basics:, in khmer/groups.yaml)")


class Live(Course):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.web = cls.repo / "app" / "content"
        cls.fresh()
        cls.code, cls.out = cls.build("--no-sound")
        cls.decks = {f.name: json.loads(f.read_text()) for f in cls.web.glob("deck*.json")}

    @classmethod
    def fresh(cls):
        cls.write(PHRASES, FINE)
        cls.write(TALKS, [TALK])
        for f in (SHIPPED, SHIPPED_WOMAN, SHIPPED_EN, RETIRED):
            cls.write(f, "")

    def setUp(self):
        """The decks as a full build would leave them: with their sounds, and Say English's beside them."""
        self.fresh()
        for name, deck in {**self.decks, "deck-en.json": {"notes": [{"id": "en-hi", "pos": 1, "dir": "LS", "km": "សួស្តី", "en": "Hi", "r": "Hi"}]}}.items():
            (self.web / name).write_text(json.dumps({k: v for k, v in deck.items() if k != "noSound"}, ensure_ascii=False))

    def ids(self, name=SHIPPED):
        return (self.deck / name).read_text().split()

    def test_a_build_without_sounds(self):
        self.assertEqual(self.code, 0, self.out)
        self.assertEqual({name: deck.get("noSound") for name, deck in self.decks.items()}, {"deck.json": True, "deck-woman.json": True})
        self.assertFalse((self.web / "audio").exists() or (self.deck / "audio").exists())
        # app/deploy/deploy.sh looks for the mark in the first 200 bytes.
        (self.web / "deck.json").write_text(json.dumps(self.decks["deck.json"]))
        self.assertIn("noSound", json.dumps(self.decks["deck.json"])[:200])

    def test_a_deck_with_the_staging_copys_recordings_says_so(self):
        self.assertNotIn("stagingVoices", self.decks["deck.json"])
        self.write("recorded-staging/manifest.json", {})
        with mock.patch.dict(os.environ, {"RECORDED_DIR": "recorded-staging"}):
            self.assertEqual(self.build("--no-sound")[0], 0)
        # app/deploy/deploy.sh looks for exactly this, there.
        for name in self.decks:
            self.assertIn('"stagingVoices":true', (self.web / name).read_text()[:200])

    def test_a_conversations_line_sets_the_scene(self):
        """Also one that begins with "you": it isn't a phrase of his own ("you say this")."""
        for deck in self.decks.values():
            self.assertEqual(next(n for n in deck["notes"] if n["id"] == "dlg-price")["lead"], {"hear": "🛒 you're at a stall"})

    def test_an_answer_comes_after_its_question(self):
        order = [n["id"] for n in self.decks["deck.json"]["notes"]]
        self.assertLess(order.index("how-much"), order.index("one-dollar"))

    def test_a_new_card_cant_go_live_unlisted(self):
        code, out = self.build("--release", "--check")
        self.assertEqual(code, 1)
        self.says(out, f"deck.json has 8 new cards that {SHIPPED} doesn't list")
        self.says(out, "npm run deck -- --release")
        self.assertEqual(self.ids(), [], "looking changes nothing")

    def test_release_lists_every_card_once(self):
        self.write(SHIPPED, "hello:listen")  # and no new line at the end
        self.assertEqual(self.build("--release")[0], 0)
        self.assertEqual(sorted(self.ids()), sorted(CARDS))
        self.assertEqual(self.ids(SHIPPED_EN), ["en-hi:listen", "en-hi:say"])
        self.assertEqual(self.build("--release", "--check")[0], 0)
        before = self.ids()
        self.assertEqual(self.build("--release")[0], 0)
        self.assertEqual(self.ids(), before)

    def test_a_build_leaves_the_lists_alone(self):
        self.write(SHIPPED, "hello:listen\n")
        for how in ("--check", "--no-sound"):
            code, out = self.build(how)
            self.assertEqual(code, 0, out)
            self.assertEqual(self.ids(), ["hello:listen"])

    def test_a_full_build_makes_every_sound_once(self):
        self.write("edge_tts.py", VOICE)
        self.addCleanup(lambda: [shutil.rmtree(d, ignore_errors=True) for d in (self.deck / "audio", self.web / "audio")])
        self.write(SHIPPED, "hello:listen\n")
        code, out = self.build()
        self.assertEqual(code, 0, out)
        self.says(out, "synthesizing")
        self.assertEqual(self.ids(), ["hello:listen"], "a build never lists cards")
        played = audio.deck_audio(self.web / "deck.json") | audio.deck_audio(self.web / "deck-woman.json")
        self.assertEqual({f.name for f in (self.web / "audio").iterdir()}, played)
        self.assertNotIn("noSound", json.loads((self.web / "deck.json").read_text()))
        hello = next(n for n in json.loads((self.web / "deck.json").read_text())["notes"] if n["id"] == "hello")
        self.assertEqual((self.web / "audio" / hello["audio"]).read_text().strip(), "km-KH-SreymomNeural +0% +0Hz សួស្តី")

        self.write(PHRASES, FINE[:1] + FINE[2:])  # hello is gone, and its sound with it
        self.write(SHIPPED, "")
        code, out = self.build()
        self.assertEqual(code, 0, out)
        self.assertNotIn("synthesizing", out)
        self.assertFalse((self.web / "audio" / hello["audio"]).exists())
        self.assertTrue((self.deck / "audio" / hello["audio"]).exists(), "it stays in the cache")

    def test_a_card_people_have_cant_disappear(self):
        self.build("--release")
        # hello is gone, how-much is only heard now, and lost its reply
        self.write(PHRASES, [phrase("one-dollar", "មួយ ដុល្លារ", "One dollar", dir="S"), phrase("how-much", "ថ្លៃ ប៉ុន្មាន?", "How much is it?", dir="L")])
        code, out = self.build("--check")
        self.assertEqual(code, 1)
        self.says(out, "hello:listen: card was shipped and is gone (the note is gone)")
        self.says(out, "how-much:say: card was shipped and is gone (its dir lost S)")
        self.says(out, "how-much:reply: card was shipped and is gone (its reply was removed")

    def test_a_living_card_isnt_retired(self):
        self.write(RETIRED, "how-much:say  2027-01-05  nobody says it\n")
        self.addCleanup(lambda: self.write(RETIRED, ""))
        code, out = self.build("--check")
        self.assertEqual(code, 1)
        self.says(out, "how-much:say: is a living card")

    def test_an_answer_in_an_earlier_band_than_its_question(self):
        self.addCleanup(lambda: self.write(PHRASES, FINE))
        self.write(PHRASES, [{**p, "band": 2} if p["id"] == "how-much" else p for p in FINE])
        code, out = self.build("--check")
        self.assertEqual(code, 1)
        self.says(out, ":one-dollar: comes before how-much")

    def test_a_card_can_be_retired_on_purpose(self):
        self.write(SHIPPED, "hello:listen\nold-phrase:say\n")
        self.assertEqual(self.build("--check")[0], 1)
        self.assertEqual(self.build("--release")[0], 1)
        self.write(RETIRED, "# why\nold-phrase:say  2027-01-05  nobody says it\n")
        self.assertEqual(self.build("--check")[0], 0)
        self.assertEqual(self.build("--release")[0], 0)

    def test_an_old_deck_cant_go_live(self):
        """Built before the newest phrases came in: it lacks a card people have. Nothing is listed then, in no ledger."""
        self.write(SHIPPED, "newer-phrase:say\n")
        for how in (["--release"], ["--release", "--check"]):
            code, out = self.build(*how)
            self.assertEqual(code, 1)
            self.says(out, "deck.json lacks 1 cards that are live", "newer-phrase:say")
        self.assertEqual((self.ids(), self.ids(SHIPPED_WOMAN)), (["newer-phrase:say"], []))

    def test_what_is_live_has_to_be_here(self):
        """An old folder: its decks and its lists agree, so only a look at the live decks (LIVE_DECKS) can tell."""
        self.build("--release")
        live = self.repo / "live"
        live.mkdir()
        self.addCleanup(shutil.rmtree, live)
        ids = (self.ids(), self.ids(SHIPPED_WOMAN))

        def release(**live_decks):
            for name, notes in live_decks.items():
                (live / f"deck{name}.json").write_text(json.dumps({"notes": notes}))
            with mock.patch.dict(os.environ, LIVE_DECKS=str(live)):
                return self.build("--release", "--check")

        self.assertEqual(release()[0], 0, "a site without any deck yet")
        man = json.loads((self.web / "deck.json").read_text())["notes"]
        self.assertEqual(release(**{"": man})[0], 0, "the same; the woman's deck isn't live yet")
        code, out = release(**{"": [*man, {"id": "newer", "dir": "LS", "practice": {"scene": {}}}], "-en": [{"id": "en-newer", "dir": "L"}]})
        self.assertEqual(code, 1)
        self.says(out, "deck.json lacks 3 cards that people have on the live site", "newer:listen newer:say newer:scene", "git pull")
        self.says(out, "deck-en.json lacks 1 cards that people have on the live site", "en-newer:listen")
        self.assertEqual((self.ids(), self.ids(SHIPPED_WOMAN)), ids)
        self.write(RETIRED, "newer:listen  2027-01-05  why\nnewer:say  2027-01-05  why\nnewer:scene  2027-01-05  why\n")
        self.write("english/ids/retired.txt", "en-newer:listen  2027-01-05  why\n")
        self.addCleanup((self.deck / "english/ids/retired.txt").unlink)
        self.assertEqual(release()[0], 0, "retired on purpose")

    def test_a_deck_without_sounds_cant_go_live(self):
        (self.web / "deck.json").write_text(json.dumps(self.decks["deck.json"]))
        code, out = self.build("--release")
        self.assertEqual((code, self.ids()), (1, []))
        self.says(out, "deck.json was built without sounds")


class Answers(Course):
    """The cards where the learner answers: which are asked, in what order, with what beside them (builder/answers.py)."""

    PHRASES = [
        phrase("hungry-q", "ឃ្លាន ទេ?", "Are you hungry?", reply="អត់ ទេ | No", reply_card=False),
        phrase("no", "អត់ ទេ", "No", gloss={"ទេ": "(not)"}, note="Louder: {អត់ ទេ}. Asking: {ខ្ញុំ អត់}. Or only {អត់}."),
        phrase("price-q", "ថ្លៃ ទេ?", "Is it expensive?", reply="អត់ ថ្លៃ | It isn't expensive", reply_ctx="🛒 a friend, you paid one dollar", reply_also=["no"],
               note="Or {ថ្លៃ ប៉ុន្មាន?}."),
        phrase("so-pretty", "ស្អាត ណាស់", "So pretty!", ctx="❤️ to her", dir="S", reply_card=False, woman={"flip": True, "reply": "អត់ ទេ | No"}),
        phrase("miss-you", "នឹក បង", "I miss you", dir="L", ctx="❤️ her, on the phone", reply="អត់ ទេ | No", reply_ctx="❤️ her, before a trip", woman="flip"),
    ]
    TALK = {**TALK, "gist": "You ask for a price. It's one dollar."}

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.lay(cls.PHRASES, "# the best first\nprice-q  # a market question\nmiss-you\n")
        cls.code, cls.out = cls.build("--no-sound")
        cls.decks = {who: json.loads((cls.repo / "app/content" / f"{name}.json").read_text()) if cls.code == 0 else {}
                     for who, name in (("him", "deck"), ("her", "deck-woman"))}

    @classmethod
    def lay(cls, phrases, answers=""):
        cls.write(PHRASES, phrases)
        cls.write(TALKS, [cls.TALK])
        cls.write("khmer/answers.txt", answers)

    def setUp(self):
        self.assertEqual(self.code, 0, self.out)

    def note(self, id, who="him"):
        return next(n for n in self.decks[who]["notes"] if n["id"] == id)

    def test_a_card_that_rests_stays_in_the_deck(self):
        """Its id, its place and its answer are as before, so nothing anybody answered is lost; it's only never asked."""
        for who in self.decks:
            n = self.note("hungry-q", who)
            self.assertIn("reply", n["practice"])
            self.assertIs(n["reply"]["rest"], True)
            self.assertNotIn("rest", self.note("price-q", who)["reply"])

    def test_an_answer_only_she_has_can_rest(self):
        self.assertNotIn("reply", self.note("so-pretty"))
        self.assertIs(self.note("so-pretty", "her")["reply"]["rest"], True)

    def test_resting_needs_no_line_in_any_list(self):
        self.addCleanup(self.write, SHIPPED, "")
        self.addCleanup(self.lay, self.PHRASES, "")
        self.write(SHIPPED, "hungry-q:reply\n")
        self.assertEqual(self.build("--check")[0], 0)
        self.lay([{k: v for k, v in p.items() if k not in ("reply", "reply_card") or p["id"] != "hungry-q"} for p in self.PHRASES])
        code, out = self.build("--check")
        self.assertEqual(code, 1)
        self.says(out, "hungry-q:reply: card was shipped and is gone", "write reply_card: false, which needs no line in any list")

    def test_an_answer_means_what_it_means_on_its_own_card(self):
        for who in self.decks:
            n = self.note("hungry-q", who)
            self.assertEqual(n["reply"]["noteId"], "no")
            self.assertEqual(n["reply"]["words"], self.note("no", who)["words"])
            self.assertEqual(n["reply"]["words"][1]["g"], "(not)")

    def test_its_own_line_other_answers_and_which_come_first(self):
        n = self.note("price-q")
        self.assertEqual(n["lead"]["reply"], "🛒 a friend, you paid one dollar")
        self.assertEqual(n["lead"]["hear"], "👋 a friend")
        self.assertEqual((n["reply"]["also"], n["reply"]["rank"]), (["no"], 1))
        self.assertEqual(self.note("miss-you")["reply"]["rank"], 2)
        self.assertNotIn("rank", self.note("hungry-q")["reply"])

    def test_in_her_deck_a_line_that_changes_sides_has_none_of_it(self):
        n = self.note("miss-you", "her")
        self.assertNotIn("reply", n.get("practice", {}))
        self.assertNotIn("reply", n["lead"])
        self.assertFalse({"rank", "rest", "also"} & set(n["reply"]))

    def test_longer_bits_in_a_note_have_their_words(self):
        bits = [s for s in self.note("no")["note"] if "km" in s]
        self.assertEqual([[w["g"] for w in s.get("words", [])] for s in bits][0], ["not", "(not)"])  # the phrase itself
        self.assertEqual([len(s.get("words", [])) for s in bits], [2, 2, 0])
        for who, d in self.decks.items():
            shown = {w["km"] for n in d["notes"] for s in n.get("note", []) for w in s.get("words", [])} | {w["km"] for p in d["drill"]["prices"] for w in p["words"]}
            self.assertEqual(shown - set(d["lexicon"]), set(), f"{who}: every word can be looked up")

    def test_a_price_has_its_words(self):
        price = next(p for p in self.decks["him"]["drill"]["prices"] if p["id"] == "pr-r2000-total-full")
        self.assertEqual([(w["r"], w["g"]) for w in price["words"]], [("awh", "comes to"), ("pi", "two"), ("poan", "thousand")])

    def test_what_happened_in_a_conversation(self):
        self.assertEqual(self.note("dlg-price")["gist"], "You ask for a price. It's one dollar.")

    def test_what_is_wrong_is_said(self):
        self.addCleanup(self.lay, self.PHRASES, "")
        self.lay([*self.PHRASES,
                  phrase("naughty", "ថ្លៃ ណាស់", "Very expensive", adult=True),
                  phrase("one", "មួយ", "One", reply_card=False),
                  phrase("two", "ពីរ", "Two", reply="អត់ ទេ | No", reply_card="no", reply_also=["naughty", "two", "gone", "no", "miss-you"]),
                  phrase("three", "បី", "Three", reply="អត់ ទេ | No", reply_ctx="a friend " + "who waits " * 5)],
                 "gone\nno\nhungry-q\nprice-q\nprice-q\n")
        code, out = self.build("--check")
        self.assertEqual(code, 1)
        self.says(out, ":one: reply_card: ", "the phrase has no reply")
        self.says(out, ":two: reply_card must be false")
        for other, wrong in (("naughty", "is for adults"), ("gone", "unknown id"), ("no", "is the reply itself"), ("miss-you", "isn't something the learner says")):
            self.says(out, ":two: reply_also: ", other, wrong)
        self.says(out, ":two: reply_also: lists the note itself")
        self.says(out, ":three: reply_ctx: start with an emoji")
        self.says(out, ":three: reply_ctx: at most 10 words")
        for line, wrong in ((1, "no phrase with id gone"), (2, "no has no card"), (3, "hungry-q isn't asked"), (5, "price-q is listed twice")):
            self.says(out, f"answers.txt:{line}: {wrong}")


class WeakAnswers(unittest.TestCase):
    def warnings(self, *items):
        E = Errors()
        leads = {i["id"]: {"hear": i["ctx"]} if i["ctx"] else {} for i in items}
        answers.warn_answers(E, items, leads, lambda it: it["reply"], lambda it: len(it["reply"].split()))
        self.assertEqual(E.errors, [], "it never stops a build")
        return E.warnings

    def q(self, id, reply="Not yet!", **more):
        return {"id": str(id), "file": "f", "dir": "LS", "ctx": "👋 a friend", "reply": reply, **more}

    def test_a_fifth_question_with_the_same_answer(self):
        four = [self.q(i, reply) for i, reply in enumerate(("Not yet!", "not yet", "Not yet.", "Not, yet"))]
        self.assertEqual(self.warnings(*four), [])
        self.assertEqual(self.warnings(*four, self.q(5, reply_card=False), self.q(6, topic="office"), self.q(7, reply_by="them")), [])
        [said] = self.warnings(*four, self.q(5))
        self.assertIn("5 questions for everyone with the same answer 'not yet'", said)

    def test_a_long_one_and_a_line_that_says_nothing(self):
        self.assertEqual(self.warnings(self.q("fine", "one two three four five six seven")), [])
        for wrong, item in (("long for an answer (8 words", self.q("x", "one two three four five six seven eight")), ("no line says", self.q("x", ctx=None)),
                            ("doesn't say who is talking", self.q("x", ctx="💬 either of you")), ("doesn't say who is talking", self.q("x", ctx="📅 making plans"))):
            [said] = self.warnings(item)
            self.assertIn(wrong, said)
            self.assertEqual(self.warnings({**item, "reply_card": False}), [])


@unittest.skipUnless(all((DECK.parent / "app/content" / f"deck{x}.json").exists() for x in ("", "-woman", "-en")), "the decks aren't built")
class YourPart(unittest.TestCase):
    """The game goes by practice.turn. Nobody is asked those cards any more, so nothing else would miss them."""

    def test_every_conversation_with_a_line_of_the_learner_has_its_part(self):
        for course, decks in (("khmer", ("deck", "deck-woman")), ("english", ("deck-en",))):
            out = {d["id"] for f in (DECK / course / "conversations").glob("*.yaml") for d in load_yaml(f.read_text(encoding="utf-8")) if d.get("turn") is False}
            for name in decks:
                talks = [n for n in json.loads((DECK.parent / "app/content" / f"{name}.json").read_text(encoding="utf-8"))["notes"] if n.get("lines")]
                self.assertGreater(len(talks), 100)
                wrong = [n["id"] for n in talks if (any(ln.get("you") for ln in n["lines"]) and n["id"] not in out) != ("turn" in n.get("practice", {}))]
                self.assertEqual(wrong, [], name)


@unittest.skipUnless(all((DECK.parent / "app/content" / f"deck{x}.json").exists() for x in ("", "-woman", "-en")), "the decks aren't built")
class AnswersOfTheCourses(unittest.TestCase):
    """What the phrases themselves have to get right, where the build can't know it."""

    @classmethod
    def setUpClass(cls):
        cls.asked = {}
        for name in ("deck", "deck-woman", "deck-en"):
            notes = json.loads((DECK.parent / "app/content" / f"{name}.json").read_text(encoding="utf-8"))["notes"]
            cls.asked[name] = {n["id"]: n for n in notes if "reply" in n.get("practice", {}) and not n["reply"].get("rest")}

    def test_are_you_ok_is_answered_with_im_fine(self):
        """The same words also mean "That's OK" and "Nothing": the card says what they mean here, in her deck too."""
        for name, questions in (("deck", {"are-you-ok-fall"}), ("deck-woman", {"are-you-ok-fall", "you-ok-q"})):
            said = {n["id"]: n["reply"]["en"] for n in self.asked[name].values() if n["en"] == "Are you OK?"}
            self.assertEqual(said, dict.fromkeys(questions, "I'm fine"), name)

    def test_why_are_you_here_has_two_answers(self):
        """Two questions a newcomer meets close together: not "on vacation" to both, which isn't true for who lives here."""
        for name in ("deck", "deck-woman"):
            a, b = (self.asked[name][i]["reply"]["r"] for i in ("holiday-or-work-q", "what-brought-you-to-cambodia-q"))
            self.assertNotEqual(a, b, name)

    def test_who_works_in_a_house_is_asked_to_be_careful(self):
        """The other card with this answer is about a guest's knee: only for who picked massage."""
        topics = {n.get("topic") for n in self.asked["deck-en"].values() if n["reply"]["r"] == "OK, I'll be careful"}
        self.assertEqual(topics, {"house", "massage"})


class Cues(unittest.TestCase):
    """The line over a phrase (decisions/0010): who says it to him, never "say this"."""

    def lead(self, ctx, dir="LS", own_ctx=lambda it: False):
        it = {"id": "x", "ctx": ctx, "dir": dir}
        return cues.lead_of(it, {}, {"x": it}, own_ctx)

    def test_who_says_it(self):
        self.assertEqual(self.lead("👋 a neighbor, saying hello"), {"hear": "👋 a neighbor, saying hello"})
        self.assertEqual(self.lead("❤️ you and her"), {"hear": "❤️ you and her"})

    def test_his_own_line_has_none_above_a_sound(self):
        for ctx in ("🛺 you, to the driver", "🏨 ប្រាប់ភ្ញៀវ", "🚌 សួរអ្នកបើកឡានក្រុង"):
            self.assertEqual(self.lead(ctx), {}, ctx)
        self.assertEqual(self.lead("💼 សួរថារួចឬនៅ"), {"hear": "💼 សួរថារួចឬនៅ"})  # he is asked
        self.assertEqual(self.lead("📱 ប្រាប់តម្លៃរួច", dir="L"), {"hear": "📱 ប្រាប់តម្លៃរួច"})  # he only hears it

    def test_what_says_nothing_beside_the_meaning(self):
        self.assertEqual(self.lead("💬 anyone"), {"bare": True})
        self.assertEqual(self.lead("🔢 number"), {"hear": "🔢 number", "bare": True})
        # Say English is for talking with foreigners: that alone tells nobody anything, on no side of a card.
        own = lambda it: True
        self.assertEqual(self.lead("🗣️ ជាមួយជនបរទេស", own_ctx=own), {"bare": True})
        self.assertEqual(self.lead("🔢 រាប់លេខ", own_ctx=own), {"hear": "🔢 រាប់លេខ", "bare": True})
        self.assertEqual(self.lead("🛒 អ្នកលក់", own_ctx=own), {"hear": "🛒 អ្នកលក់", "say": "🛒 អ្នកលក់"})

    def test_a_couples_line_changes_sides(self):
        for his, hers in (
            ("❤️ to her, texting", "❤️ him, texting"),
            ("😤 her, texting", "😤 to him, texting"),
            # Only who speaks: written out, for "her" alone reads like a slip of the pen.
            ("❤️ she says it to you", "❤️ to him"),
            ("❤️ to her", "❤️ he says it to you"),
            ("👋 a neighbor", None),
        ):
            self.assertEqual(learner.flip_ctx(his), hers, his)

    def test_a_question_that_others_answer_has_a_real_moment(self):
        """Its line stands over the answer too, where "she says it to you" would seem to be about the answer."""
        for ctx, wrong in (("😤 she says it to you", 1), ("😤 her, gone cold", 0)):
            q = {"id": "q", "file": "f", "ctx": ctx, "dir": "L", "en": "I'm mad at you"}
            a = {"id": "a", "file": "f", "ctx": "😤 to her", "dir": "S", "en": "What did I do wrong?"}
            by_id, answers = {"q": q, "a": a}, {"a": "q"}
            E = Errors("man")
            cues.check_cues(E, [q, a], answers, {i: cues.lead_of(it, answers, by_id, lambda _: False) for i, it in by_id.items()}, by_id)
            self.assertEqual(sum("answers this one" in str(e) for e in E.errors), wrong, ctx)

    def test_his_own_reply_is_the_others_once_the_roles_change(self):
        it = {"id": "x", "km": "ក", "en": "Hug me", "ctx": "❤️ her, hugging you", "dir": "LS", "reply": "ខ | Come here", "reply_by": "you", "woman": "flip"}
        self.assertEqual(learner.for_learner(Errors("man"), "x", it, "man")["reply_by"], "you")
        self.assertEqual(learner.for_learner(Errors("woman"), "x", it, "woman")["reply_by"], "them")

    def test_a_line_of_only_her_is_an_error(self):
        for ctx, wrong in (("❤️ her", 1), ("❤️ her, on the phone", 0), ("❤️ she says it to you", 0)):
            it = {"id": "x", "file": "f", "ctx": ctx, "dir": "L", "en": "I miss you"}
            E = Errors("man")
            cues.check_cues(E, [it], {}, {"x": cues.lead_of(it, {}, {"x": it}, lambda _: False)}, {"x": it})
            self.assertEqual(sum("say where or when" in str(e) for e in E.errors), wrong, ctx)


class Headings(unittest.TestCase):
    def test_a_heading_without_phrases_in_this_deck_is_left_out(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "groups.yaml"
            path.write_text("health:\n  - label: Pain\n    notes: headache\n  - label: Women's health\n    notes: period-pain\n")
            head, period = ({"id": i, "theme": "health"} for i in ("headache", "period-pain"))
            E = Errors("man")
            E.elsewhere = {"period-pain"}
            labels, of = around.load_groups(E, [head], path)
            self.assertEqual((labels, of, E.errors), ({"health": ["Pain"]}, {"headache": "Pain"}, []))
            E = Errors("woman")
            labels, _ = around.load_groups(E, [head, period], path)
            self.assertEqual((labels, E.errors), ({"health": ["Pain", "Women's health"]}, []))


class WhoIsWhoByEar(unittest.TestCase):
    def pitches(self, *lines):
        d = {"lines": [{"who": who, "spk": spk, **({"you": True} if who == "you" else {})} for who, spk in lines]}
        return {ln["who"]: audio.line_voice(d, ln).partition("@")[2] for ln in d["lines"]}

    def test_the_other_voice_stays_as_it_is(self):
        self.assertEqual(self.pitches(("seller", "f"), ("you", "m")), {"seller": "", "you": ""})

    def test_somebody_with_his_own_voice(self):
        self.assertEqual(self.pitches(("her brother", "m"), ("you", "m")), {"her brother": "-25Hz", "you": ""})
        self.assertEqual(self.pitches(("a boy", "m"), ("you", "m")), {"a boy": "+45Hz", "you": ""})

    def test_two_others_with_one_voice(self):
        self.assertEqual(self.pitches(("noodle seller", "f"), ("you", "m"), ("your daughter", "f")),
                         {"noodle seller": "", "you": "", "your daughter": "+45Hz"})
        self.assertEqual(self.pitches(("a cook", "m"), ("a driver", "m")), {"a cook": "", "a driver": "-25Hz"})
        self.assertEqual(self.pitches(("host mother", "f"), ("her daughter", "f")), {"host mother": "-25Hz", "her daughter": ""})
        self.assertEqual(self.pitches(("a cook", "m"), ("you", "m"), ("a driver", "m")), {"a cook": "-25Hz", "you": "", "a driver": "-45Hz"})


class Silence(unittest.TestCase):
    @unittest.skipUnless(audio.ffmpeg_ok(), "needs ffmpeg")
    def test_a_silent_answer_isnt_a_sound(self):
        with tempfile.TemporaryDirectory() as d:
            for name, source in (("silence", "anullsrc=r=24000:cl=mono"), ("tone", "sine=f=300:r=24000")):
                subprocess.run([audio.FFMPEG, "-loglevel", "error", "-f", "lavfi", "-i", source, "-t", "1", f"{d}/{name}.mp3"], check=True)
            self.assertTrue(audio.silent(Path(d) / "silence.mp3"))
            self.assertFalse(audio.silent(Path(d) / "tone.mp3"))


class NoService(unittest.TestCase):
    def test_a_service_that_refuses_everything_isnt_asked_forever(self):
        asked = []

        class Communicate:
            def __init__(self, text, *_, **__):
                asked.append(text)

            async def save(self, path):
                raise ConnectionError("403")

        jobs = [(f"kd-{i}.mp3", "km-KH-PisethNeural", str(i), "+0%") for i in range(500)]
        with tempfile.TemporaryDirectory() as d, mock.patch.object(audio, "AUDIO", Path(d)), mock.patch("asyncio.sleep", mock.AsyncMock()), \
                mock.patch.dict(sys.modules, edge_tts=mock.Mock(Communicate=Communicate)), contextlib.redirect_stdout(io.StringIO()) as out:
            failed = asyncio.run(audio.synth_all(jobs))
        self.assertTrue(failed)
        self.assertLess(len(set(asked)), 30)
        self.assertIn("Not one sound could be made", out.getvalue())


class OneSound(unittest.TestCase):
    """What npm start asks for when the public site doesn't have a sound."""

    def ask(self, name, **modules):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(audio, "OUT", Path(d)), mock.patch.object(audio, "AUDIO", Path(d) / "audio"), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            job = ("kd-0123456789ab.mp3", "km-KH-PisethNeural", "សួស្តី", "+0%")
            audio.make_sounds([job, job], True, "khmer")
            audio.make_sounds([], True, "english")
            with mock.patch("importlib.util.find_spec", lambda _: modules.get("edge_tts")), mock.patch.dict(sys.modules, modules):
                wrong = audio.make_one(name)
            self.assertIn("1 sounds of this deck don't exist yet", out.getvalue())
            self.assertNotIn("synthesizing", out.getvalue())
            return wrong, (Path(d) / "audio" / name).exists()

    def test_made_if_the_voices_are_installed(self):
        voice = {}
        exec(VOICE, voice)
        self.assertEqual(self.ask("kd-0123456789ab.mp3", edge_tts=mock.Mock(Communicate=voice["Communicate"])), (None, True))

    def test_or_one_line_says_why_not(self):
        wrong, made = self.ask("kd-0123456789ab.mp3")
        self.assertFalse(made)
        self.assertIn('No sound yet for "សួស្តី": it\'s made when the change is merged', wrong)
        self.assertNotIn("\n", wrong)

    def test_a_name_of_no_phrase(self):
        self.assertIn("no phrase of the decks built here", self.ask("kd-ffffffffffff.mp3")[0])
