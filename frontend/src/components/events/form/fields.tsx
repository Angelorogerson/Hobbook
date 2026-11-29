import type { ReactNode } from 'react'
import type { FormState } from './formLogic'

export type Errors = Record<string, string>
export type SetField = <K extends keyof FormState>(k: K, v: FormState[K]) => void

/** What every block of the form gets to wire its fields to the error state. */
export interface FieldKit {
  /** aria-invalid / aria-describedby for the field that reports error `name`. */
  fieldProps: (name: string) => { 'aria-invalid': boolean; 'aria-describedby': string | undefined }
  /** The inline message for error `name`, if any. */
  err: (name: string) => ReactNode
}

export function fieldKit(errors: Errors): FieldKit {
  return {
    fieldProps: (name) => ({
      'aria-invalid': !!errors[name],
      'aria-describedby': errors[name] ? `err-${name}` : undefined,
    }),
    err: (name) =>
      errors[name] ? (
        <span id={`err-${name}`} className="error">
          {errors[name]}
        </span>
      ) : null,
  }
}
