import { useNavigate } from 'react-router'
import { rememberSet, type DrillSet } from '../../lib/drill'
import { useT } from '../../lib/i18n'
import { Segmented } from '../ui/Segmented'

/**
 * Prices, times or phone numbers, where there is a choice: above the first question and at the end of a round. Today opens the last
 * choice again. Another one takes this one's place in history.
 */
export function NumberSwitches({ kind, kinds, className }: { kind: DrillSet; kinds: DrillSet[]; className?: string }) {
  const navigate = useNavigate()
  const t = useT('enapp').numbers
  if (kinds.length < 2) return null
  return (
    <div className={className}>
      <Segmented
        label={t.pick}
        value={kind}
        onChange={(set) => {
          rememberSet(set)
          void navigate(`/drill/${set}`, { replace: true })
        }}
        options={kinds.map((k) => ({ value: k, label: t.short[k] }))}
      />
    </div>
  )
}
