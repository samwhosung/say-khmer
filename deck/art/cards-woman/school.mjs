// What children call a teacher: here the woman is the learner herself, and the man is a colleague.
import { teacher } from '../cards/46b.mjs'
export default {
  'call-teacher-woman': () => teacher({ who: 'you', x: 44, w: 44, h: 72, mouth: 'open' }, true),
  'call-teacher-man': () => teacher({ who: 'dad', x: 32, w: 50, h: 82, md: .28 }),
}
