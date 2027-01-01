// Interface text: what a card asks of him (decisions/0024): the words in its head, the big button under it, and one sentence the
// first time a kind comes up. English is the Khmer course's interface; km is the English course's (Khmer UI). See GLOSSARY.md.

/**
 * `verb` and `line`: the head of the front. `back`: its one row on the answer side, the question “Not yet” and “Got it” answer.
 * `ask`: the task in one line, for a screen with a title of its own (the first run) and a screen reader.
 */
interface TaskText {
  verb: string
  line: string
  back: string
  ask?: string
}

const en = {
  tasks: {
    listen: { verb: 'Listen', line: 'What does it mean?', back: 'Did you understand it?' },
    talk: { verb: 'Listen', line: 'A conversation: what’s going on?', back: 'Did you get what’s going on?' },
    say: { verb: 'Say this', line: 'in Khmer, out loud', back: 'Did you say it like this?', ask: 'Say this in Khmer' },
    reply: { verb: 'Answer them', line: 'in Khmer, any answer that works', back: 'Would your answer have worked?' },
    // A conversation with a part for him: they talk, it's his turn, his line is shown.
    theirTurn: { verb: 'Listen', line: 'Then it’s your turn', back: 'Could you have kept it going?' },
    /** After his last line. */
    turnEnd: { verb: 'Listen', line: 'It’s almost over', back: 'Could you have kept it going?' },
    /** Also where he speaks first, so nothing about what was said. */
    turn: { verb: 'Your turn', line: 'Say it in Khmer, in your own words', back: 'Could you have kept it going?' },
    /** His line is given, word for word: the same as on a say card. */
    turnSay: { verb: 'Say this', line: 'in Khmer, out loud', back: 'Could you have kept it going?' },
    /** No question: there are no two buttons here that would answer it. */
    turnShown: { verb: 'Compare', line: 'with what you just said', back: 'Could you have kept it going?' },
    look: { verb: 'New phrase', line: 'Listen, then say it out loud', back: 'New phrase' },
  } satisfies Record<string, TaskText>,
  /** The line of a new phrase that only others say. */
  heard: 'Someone says this to you',
  /** The big button, where one tap shows the answer: it says what comes. */
  show: {
    listen: 'Show the meaning',
    talk: 'Show the meaning',
    say: 'Show the Khmer',
    reply: 'Show one answer',
  },
  /** Once each on a phone: under the head of the first card of a kind, and beside the first phrase that opens. */
  first: {
    reply: 'Someone says this to you. Don’t translate it: answer them, out loud, in Khmer. Got it means you understood them and your answer fits.',
    turn: 'You take turns. When it’s yours, say your line out loud.',
    /** On the first answer side with a phrase that opens. */
    tap: 'Tap any phrase to hear it and see its words.',
  },
}

const km: typeof en = {
  tasks: {
    listen: { verb: 'ស្តាប់', line: 'មានន័យថាម៉េច?', back: 'ស្តាប់យល់ទេ?' },
    talk: { verb: 'ស្តាប់', line: 'ការសន្ទនា៖ គេនិយាយពីអី?', back: 'ស្តាប់យល់ថាគេនិយាយពីអីទេ?' },
    say: { verb: 'និយាយឃ្លានេះ', line: 'ជាភាសាអង់គ្លេសឲ្យឮៗ', back: 'អ្នកនិយាយស្រដៀងទេ?', ask: 'និយាយឃ្លានេះជាភាសាអង់គ្លេស' },
    reply: { verb: 'ឆ្លើយគេវិញ', line: 'ឆ្លើយជាភាសាអង់គ្លេស បែបណាក៏បាន', back: 'ចម្លើយរបស់អ្នកប្រើបានទេ?' },
    theirTurn: { verb: 'ស្តាប់', line: 'បន្ទាប់មកដល់វេនអ្នក', back: 'អ្នកអាចនិយាយបន្តបានទេ?' },
    turnEnd: { verb: 'ស្តាប់', line: 'ជិតចប់ហើយ', back: 'អ្នកអាចនិយាយបន្តបានទេ?' },
    turn: { verb: 'ដល់វេនអ្នក', line: 'និយាយជាភាសាអង់គ្លេស បែបណាក៏បាន', back: 'អ្នកអាចនិយាយបន្តបានទេ?' },
    turnSay: { verb: 'និយាយឃ្លានេះ', line: 'ជាភាសាអង់គ្លេសឲ្យឮៗ', back: 'អ្នកអាចនិយាយបន្តបានទេ?' },
    turnShown: { verb: 'ប្រៀបធៀប', line: 'នឹងឃ្លាដែលអ្នកទើបនិយាយ', back: 'អ្នកអាចនិយាយបន្តបានទេ?' },
    look: { verb: 'ឃ្លាថ្មី', line: 'ស្តាប់ រួចនិយាយតាមឲ្យឮៗ', back: 'ឃ្លាថ្មី' },
  },
  heard: 'គេនិយាយមកកាន់អ្នក',
  show: {
    listen: 'បង្ហាញន័យ',
    talk: 'បង្ហាញន័យ',
    say: 'បង្ហាញភាសាអង់គ្លេស',
    reply: 'បង្ហាញចម្លើយមួយ',
  },
  first: {
    // The English has one sentence more: what “Got it” means here.
    reply: 'គេនិយាយមកកាន់អ្នក។ កុំបកប្រែ ឆ្លើយគេវិញជាភាសាអង់គ្លេសឲ្យឮៗ។',
    turn: 'អ្នក និងគេ និយាយម្តងម្នាក់។ ដល់វេនអ្នក និយាយឃ្លារបស់អ្នកឲ្យឮៗ។',
    tap: 'ចុចលើឃ្លាណាមួយ ដើម្បីមើលន័យពាក្យនីមួយៗ',
  },
}

export default { en, km }
