import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type SelectOption = { value: string; label: string }

/** Small accessible menu control used in forms and the workflow editor. */
export default function SelectField({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const selected = Math.max(0, options.findIndex(option => option.value === value))

  useEffect(() => {
    function closeOutside(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => document.removeEventListener('mousedown', closeOutside)
  }, [])

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') { setOpen(false); return }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { setActive(selected); setOpen(true); return }
      setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) { setActive(selected); setOpen(true) }
      else { onChange(options[active].value); setOpen(false) }
    }
  }

  return <div className="select-field" ref={root}>
    <button type="button" className="select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onKeyDown={onKeyDown} onClick={() => { setActive(selected); setOpen(current => !current) }}>
      <span>{options[selected]?.label}</span><ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <div className="select-menu" role="listbox" aria-label={ariaLabel}>{options.map((option, index) => <button type="button" role="option" aria-selected={option.value === value} className={`select-option ${index === active ? 'focused' : ''}`} key={option.value} onMouseEnter={() => setActive(index)} onClick={() => { onChange(option.value); setOpen(false) }}><span>{option.label}</span>{option.value === value && <Check size={15} />}</button>)}</div>}
  </div>
}
