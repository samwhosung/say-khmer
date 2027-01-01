# 0027 — A phrase somebody had rests for two days

date: 2027-01-01
status: accepted

Whoever studies every day got phrases again that they had right the day before. No single card came too soon. The phrase came back through its other cards: hearing it, saying it, answering with it.

- An answer card that was due waited while another card of its phrase was studied that day. So it landed on the next day, and as the card due for longest it stood first.
- Hearing and saying one phrase had no distance from each other at all.
- A catch-up day began with the youngest cards, which are yesterday's.

Now:

- **A phrase somebody had rests for two whole days, in every form** (`lib/rest.ts`). Had on Monday, back on Thursday at the earliest. One card of a phrase comes a day, never two.
- **A card they missed comes on its day.** Only that card, not the whole phrase.
- **A phrase keeps no card waiting longer than a week.** "OK, sure" answers many questions, so one of them was always just up. The week starts on the first day the phrase was had while the card was due. Days off don't use it up, or after two weeks away both sides of a phrase would come on two days in a row.
- **The session opens with ten cards of the phrases had longest ago,** also when catching up. Then comes what was missed the last time, so whoever stops early gets to it, then the others.
- **Saying a phrase for the first time isn't held back:** a new person says their first phrases the next day. Of those it's time to say, the ones that don't rest go first.

No due date changes, and nothing new is stored: the log gives the same dates as before, and an older version goes on with its own rules. What rests isn't counted as waiting, so there are fewer catch-up days.

## What it costs

- The easy repeats are gone, so a little more is missed: in simulated study one to four reviews in a hundred. As many phrases are remembered after three months.
- Whoever keeps studying on a second phone with an older version does lose a little: that phone still brings yesterday's phrases, and this one then lets them rest again. In simulated study it was 11 phrases of 515 after three months with every other day on the old phone, and 6 with one day in five. Updated within a month, there was no difference to be seen.
- The first day after a break can be longer than before. What rests doesn't count, so a pile often stays under the line for a catch-up day, which is one and a half times the minutes. The days after it are shorter.
- After a rollback, or on a phone that hasn't updated, a day that was finished shows reviews again. Nothing is lost.
- New people meet their first answer cards some days later: those wait for a phrase that has rested as well.

## Rejected

- **Changing the memory model in the same release** (weights, retention, difficulty). Single cards were fine, every date of everybody would move at once, and alone it makes the share of yesterday's phrases larger.
- **Moving the due date of the other cards after an answer.** The same effect, but every version would have to replay it the same way, for ever.
- **Three days of rest.** As good in the simulations, but more cards wait on any day.
- **Holding the first Say back as well.** New people would say nothing for their first six days.

## Not checked

A simulation knows only the ways of learning somebody thought of. Whether two days feel right is for the people who use it to say.
