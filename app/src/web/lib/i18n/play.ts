// Interface text: the practice games (the strip on Today, a round and its end, one section per game).
// English is the Khmer course's interface; km is the English course's (Khmer UI), where the sets are
// for work and study more than for going out. See GLOSSARY.md.
//
// Words a game shares with the study screen come from there: what a card asks and its big button (cards), "Not yet" and "Got it"
// (study.rating, study.ratingOwn), "Undo" (study.topBar), "You could say", "Can’t load the sound" (study.faces), the your-turn card
// (study.dialogue), "Copy" and "Learn 6 of these next" (phrases), "Close" and "Done" (common). The numbers and Sounds have their own
// words in enapp.ts.
const en = {
  /** The tiles on Today. A game's own title is the same word. */
  strip: {
    label: 'More practice',
    packs: 'Heading out',
    part: 'Your part',
    prices: 'Prices',
    /** The same tile where there are times and phone numbers too. */
    numbers: 'Numbers',
    sounds: 'Sounds',
  },
  round: {
    progress: 'Progress',
    /** What the two answers answer, for screen readers, where no card's head says it. */
    howDidItGo: 'How did it go?',
    next: 'Next',
    /** These four: only in the browser tests of the old number drill. They go with it. */
    notYet: 'Not yet',
    hadIt: 'I had it',
    notYetMeaning: 'Not yet',
    hadMeaning: 'I had it',
    score: (right: number, total: number) => `${right} of ${total}`,
    /** Above everything he missed, each to hear and to open. (The Khmer says "listen once more", as after a session.) */
    missed: 'Missed',
    /** The quiet button at the end: another round, or where he missed something only that. */
    again: 'Another round',
    onlyThese: (n: number): string => (n === 1 ? 'Only this one again' : `Only these ${n} again`),
    /** Once at every end: a round is no review. */
    justForFun: 'Just for fun: your reviews don’t change.',
  },
  part: {
    /** On a conversation's row. */
    yourLines: (n: number) => `${n} ${n === 1 ? 'line' : 'lines'} for you`,
    /** The button on a conversation's own page. */
    play: 'Play your part',
    /** The list's two headings. The second is also what its check mark says to a screen reader. */
    notPlayed: 'Not played yet',
    played: 'Played',
    /** The end: hear it all once more. */
    whole: 'The whole conversation',
    again: 'Again',
    next: 'Next conversation',
  },
  packs: {
    where: 'Where are you headed?',
    met: (n: number, total: number) => `${n} of ${total} started`,
    warmUp: 'Warm up',
    /** The end of a warm-up, over the last lines of his that went well. */
    useOne: 'Go use one.',
    /** A set to copy from (Sweet texts): the next line. */
    another: 'Another',
    phrases: 'All the phrases',
  },
}

const km: typeof en = {
  strip: {
    label: 'ហាត់បន្ថែម',
    packs: 'ត្រៀមខ្លួន',
    part: 'ហាត់សន្ទនា',
    prices: 'តម្លៃ',
    numbers: 'លេខ',
    sounds: 'សំឡេងពិបាក',
  },
  round: {
    progress: 'ហាត់ដល់ណាហើយ',
    howDidItGo: 'ម៉េចដែរ?',
    next: 'បន្ទាប់',
    notYet: 'មិនទាន់បាន',
    hadIt: 'និយាយបាន',
    notYetMeaning: 'មិនទាន់ចាំ',
    hadMeaning: 'ចាំបាន',
    // No-break spaces: a number stays with its words when the line wraps.
    score: (right, total) => `បាន\u00a0${right} ក្នុងចំណោម\u00a0${total}`,
    missed: 'ស្តាប់ម្តងទៀត',
    again: 'លេងមួយជុំទៀត',
    onlyThese: (n) => `សួរតែ\u00a0${n}\u00a0សំណួរនេះម្តងទៀត`,
    justForFun: 'គ្រាន់តែលេងកម្សាន្ត មិនរាប់ចូលក្នុងមេរៀនទេ។',
  },
  part: {
    yourLines: (n) => `អ្នកត្រូវនិយាយ ${n} ឃ្លា`,
    play: 'ហាត់សន្ទនានេះ',
    notPlayed: 'មិនទាន់ហាត់',
    played: 'ហាត់រួចហើយ',
    whole: 'ការសន្ទនាទាំងមូល',
    again: 'ម្តងទៀត',
    next: 'ការសន្ទនាបន្ទាប់',
  },
  packs: {
    where: 'ត្រៀមខ្លួនសម្រាប់អី?',
    met: (n, total) => `បានចាប់ផ្តើម\u00a0${n}/${total}`,
    warmUp: 'ហាត់ត្រៀម',
    useOne: 'យកមួយទៅនិយាយមើល។',
    another: 'ឃ្លាផ្សេង',
    phrases: 'ឃ្លាទាំងអស់',
  },
}

export default { en, km }
