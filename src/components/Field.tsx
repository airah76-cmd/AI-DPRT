// A labelled form field with its error message (ticket 12). The error is linked
// to the control, so screen readers read it with the field.
import { useId, type ReactNode } from 'react'

export type ControlProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

export function Field({
  label,
  error,
  className = '',
  children,
}: {
  label: string
  error?: string
  className?: string
  /** Draws the input; spread the given props on it. */
  children: (control: ControlProps) => ReactNode
}) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(error ? { 'aria-invalid': true as const, 'aria-describedby': errorId } : {}) })}
      {error && (
        <span id={errorId} className="error">
          {error}
        </span>
      )}
    </div>
  )
}

/** Moves the keyboard to the first field with an error, so it is read out. */
export function focusFirstInvalid(form: HTMLElement | null) {
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
