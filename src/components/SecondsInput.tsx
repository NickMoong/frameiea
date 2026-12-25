import { useState } from 'react'

const MIN_SEC = 0.3
const MAX_SEC = 30

interface SecondsInputProps {
  label: string
  valueMs: number
  onChange: (ms: number) => void
  step: number
  className: string
}

/** Duration field in seconds. Keeps what is being typed, e.g. "4." on the way to "4.5". */
export function SecondsInput({ label, valueMs, onChange, step, className }: SecondsInputProps) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <input
      type="number"
      aria-label={label}
      min={MIN_SEC}
      max={MAX_SEC}
      step={step}
      value={draft ?? (valueMs / 1000).toFixed(1)}
      onChange={(e) => {
        setDraft(e.target.value)
        const sec = Number.parseFloat(e.target.value)
        if (sec >= MIN_SEC && sec <= MAX_SEC) onChange(Math.round(sec * 1000))
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  )
}
