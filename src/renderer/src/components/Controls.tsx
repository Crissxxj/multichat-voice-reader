import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Icon } from '@renderer/components/Icon'

interface ToggleProps {
  checked: boolean
  disabled?: boolean
  label: string
  description?: string
  onChange: (checked: boolean) => void | Promise<boolean>
}

export function Toggle({
  checked,
  disabled = false,
  label,
  description,
  onChange
}: ToggleProps): React.JSX.Element {
  return (
    <label className={`toggle-row${disabled ? ' is-disabled' : ''}`}>
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        {description ? <span className="toggle-description">{description}</span> : null}
      </span>
      <span className="switch">
        <input
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onChange={(event) => void onChange(event.currentTarget.checked)}
          type="checkbox"
        />
        <span aria-hidden="true" className="switch-track">
          <span className="switch-thumb" />
        </span>
      </span>
    </label>
  )
}

interface StatusBadgeProps {
  state: string
  label?: string
}

const stateLabels: Record<string, string> = {
  connected: 'Conectado',
  connecting: 'Conectando',
  disconnected: 'Desconectado',
  error: 'Error',
  unavailable: 'No disponible',
  idle: 'En espera',
  speaking: 'Hablando',
  paused: 'Pausado'
}

export function StatusBadge({ state, label }: StatusBadgeProps): React.JSX.Element {
  return (
    <span className={`status-badge status-${state}`}>
      <span className="status-dot" />
      {label ?? stateLabels[state] ?? state}
    </span>
  )
}

interface TokenListEditorProps {
  values: string[]
  placeholder: string
  addLabel: string
  emptyLabel: string
  disabled?: boolean
  onChange: (values: string[]) => Promise<boolean>
}

export function TokenListEditor({
  values,
  placeholder,
  addLabel,
  emptyLabel,
  disabled = false,
  onChange
}: TokenListEditorProps): React.JSX.Element {
  const [items, setItems] = useState<string[]>(values)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setItems(values)
  }, [values])

  const commit = async (next: string[]): Promise<void> => {
    setBusy(true)
    const saved = await onChange(next)
    setBusy(false)
    if (saved) setItems(next)
  }

  const add = async (event?: FormEvent): Promise<void> => {
    event?.preventDefault()
    const value = draft.trim()
    if (!value || busy) return
    if (items.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setDraft('')
      return
    }
    const next = [...items, value]
    setDraft('')
    await commit(next)
  }

  const remove = (value: string): void => {
    if (busy) return
    void commit(items.filter((item) => item !== value))
  }

  return (
    <div className="token-editor">
      <form className="token-input-row" onSubmit={(event) => void add(event)}>
        <input
          disabled={disabled || busy}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder={placeholder}
          value={draft}
        />
        <button
          className="button button-secondary button-compact"
          disabled={disabled || busy || !draft.trim()}
          type="submit"
        >
          <Icon name="plus" size={16} />
          {addLabel}
        </button>
      </form>
      {items.length > 0 ? (
        <div className="token-list" aria-label="Elementos configurados">
          {items.map((item) => (
            <span className="token-chip" key={item}>
              {item}
              <button
                aria-label={`Eliminar ${item}`}
                disabled={disabled || busy}
                onClick={() => remove(item)}
                title="Eliminar"
                type="button"
              >
                <Icon name="close" size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="token-empty">{emptyLabel}</p>
      )}
    </div>
  )
}

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps): React.JSX.Element {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}

interface SectionHeadingProps {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action
}: SectionHeadingProps): React.JSX.Element {
  return (
    <div className="section-heading">
      <div>
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="section-heading-action">{action}</div> : null}
    </div>
  )
}
