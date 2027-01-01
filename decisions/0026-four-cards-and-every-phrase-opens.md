# 0026 — Four cards, fewer games, and every phrase opens

date: 2027-01-01
status: accepted

By the end of December daily study had seven kinds of cards and the app seven games, each with rules, words and buttons of its own. Whoever studied had to work out again and again what this one wanted. "Answer them" was the card that taught most and worked worst: 45 questions of Say Khmer had "OK, sure" as their answer and 36 "it's nothing", many asked for a fact only the learner knows, and many lines over the sound said "either of you" or "making plans". And what a word meant could be looked up in some places and not in others.

Now there is less, and it is the same everywhere. This replaces parts of 0009 (scenes and turns in daily study), 0010 (the bubble on a Say card), 0014 ("Seen once"), 0015 (which games, and how a round goes) and 0024 (the table of tasks, the answer side). What those say about why still holds.

## What somebody has to know

1. **The color on top is the job.** Gray: understand them. Pale orange: say exactly this. Solid orange: answer in your own words.
2. **A bubble is a voice.** The other person's is ink, on the left. The learner's is orange, on the right.
3. **Every answer side has the same order.**
4. **Tap a phrase: you hear it, and its words open under it. Tap a word: its sheet opens.**
5. **Not yet, or Got it,** in study and in games.

## Four cards

Daily study asks **Listen** (a phrase or a conversation), **Say this** and **Answer them**, and shows a **New phrase** before it's asked.

- **Scenes and conversation turns aren't asked any more.** A scene asked for a phrase that its Say card asks for already; a turn took as long as half a dozen cards, and the game Your part does the same better. One rule takes them out, `isDaily`, before anything is counted, so nothing stays due for ever. They stay in the deck: ids are forever (0003), older apps still use them, and what people answered counts in their Stats.
- **Weak answers rest** (`reply_card: false`). Say Khmer asks 665 of its 922 questions (610 of 848 in the woman's deck), Say English 1,149 of 1,517. A question stays if it calls for an answer, most people would answer the same kind of thing, the line says who is talking and the one fact nobody could know (40 questions of Say English that anybody could ask, like "What's your name?", have no line), and it isn't the fifth for everyone with the same answer. 93 of Say English's rest only until a Khmer speaker has read a better line.
- **No echo.** An answer doesn't come back while it's among the last ten new ones, unless that was more than 21 days ago, and no two new ones of a day begin alike. Six simulated learners: with 7 days in place of 21 the rule did almost nothing, and with 21 nobody got fewer new cards.
- **Today counts two things:** new phrases, and what there is to review. Saying a phrase for the first time and answering one are reviews too: whoever plans a morning only wants to know what is new.

## Every answer side

Who and where · what they said (only Answer them) · the drawing · the phrase, its script and its meaning · its sound · its words, always open · Build it up · one box with the rest, each part with its label.

- **The words count as something that has to be in sight.** The drawing gets lower for them, and leaves when there's nothing left of it.
- **"You could say" stands over every answer of the learner's,** also on a new phrase, so that question and answer are learned as a pair. The other person's is called "They answer". Who says a phrase to the learner stands under "When you hear it", since the drawing often shows the learner saying it.
- **The head asks what the two buttons answer:** "Did you understand it?", "Did you say it like this?", "Would your answer have worked?".
- **A new phrase that only others say** is gray, with "Someone says this to you": there is nothing to say.
- **After a conversation, one sentence says what happened** (`gist`), for whoever wants to check if they got the point. Say Khmer only: Say English's would be new Khmer, and that waits for a reader.

## The fronts

- **Say this:** the question it answers is plain text, "They say: Where are you from?". Without it nobody can say what "Not yet" or "For here" means (0010); in a bubble it looked like a card to answer. What is only about the phrase ("men say it") leaves the quotation marks.
- **Answer them has one help at rest,** "Show what they said". Only after it comes the second, "Give me an idea", for whoever still doesn't know what to say. Either marks Not yet. What they say is always in the other person's voice.
- **Only the big button and empty space show the answer.** A tap on the spelling plays it again. The spelling takes the place of its button, and the play button doesn't move.

## Tap anything

A phrase that stands with its meaning has a dotted line under each word and opens where it stands: on cards, in notes, in games, in the greeting, the quick check, the search and the first run. The word's sheet says first what the word means *here*, then what else it can mean. One thing only plays: a bit of English inside a note of Say English with a word the lexicon doesn't have (253 of 2,677).

In study and in a round nothing leads away: the sheet shows five phrases and no links. On a front, before the answer is out, it shows none, because the answer was often one of them. Rows that lead to a phrase's page stay links.

## The games

Heading out, Your part, Prices (in Say English Numbers), and Sounds where the app has it. Comebacks, Pictures and Mix it up are gone: the first was Answer them against a clock, the second asked for less than a Listen card, and the third made up sentences that nobody has all read or heard. Links to them lead to Today. The made-up sentences stay in the deck for older apps and for flags.

- **A round is made of the daily cards:** same head, same answer side, same two answers, same row on top with Undo and the flag.
- **The end is the same everywhere:** the score, everything that was missed, each to open, then Done, or only the missed ones again.
- **Heading out** deals ten phrases at most, five of them new, in the order the evening goes. What this set hasn't asked lately comes first, so leaving in the middle costs nothing. A new phrase is asked at least three cards after it was shown.
- **Your part** keeps a list of what was played and what wasn't. The talk grows down from one place. A line given word for word has the pale head of Say this, a situation the solid one.
- **Prices:** hear five, then say the same five in another order. After each one its words say what they mean, so that "muoy meun pram" taken for 60,000 explains itself.
- **Still true from 0015:** nothing is logged, no review moves, no points, and only phrases somebody has met, but for the new ones in Heading out and a conversation opened from its own page.

## In the deck

New fields, all optional, so an older app ignores them and this one works without them: `reply.rest`, `reply.also` (other right answers, picked by hand), `reply.rank` (the 40 best questions come first), `lead.reply` (a line of its own over an answer card), `gist`, and `words` on prices and on longer bits in notes. How to write them is in `deck/khmer/STYLE.md` and `deck/english/STYLE.md`.

## Rejected

- **Retiring the weak answer cards' ids.** It can't be taken back, it lowers people's numbers in Stats, and in sets "they say it" would turn into "you say it" for some phrases.
- **Dropping the question on Say this.** Of the 277 phrases in Say Khmer that answer something only 8 share their English with another one, but 88 have three English words or fewer.
- **Marking "First word" as Not yet.** It's only there on a phrase that keeps slipping, and would keep it slipping.
- **A page before Prices to choose hearing or saying,** and the switch there was: one more choice before every round.
- **Links out of study and games,** and saving a round for the way back.
- **A clock, points, speech recognition.**

## Not checked

No learner has used all of this together yet: whether people still say only the sentence when its question stands above it as plain text has to be watched. Saying a price right after hearing it is easier than saying it cold. Which answers rest, and the sentences about conversations, were judged by AI readers. Some short Khmer texts in Say English are new, and no Khmer speaker has read them.
