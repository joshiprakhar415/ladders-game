interface Props<T extends string> {
  label: string
  options: readonly (readonly [T, string])[]
  value: T | null
  onPick: (value: T) => void
}

/** Pick one of a few: a row of chips under a label. */
export default function Choice<T extends string>({ label, options, value, onPick }: Props<T>) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="chips">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>
        ))}
      </div>
    </div>
  )
}
