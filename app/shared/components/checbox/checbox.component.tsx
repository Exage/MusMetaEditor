import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { mergeClassNames } from '@/app/shared/utils'
import styles from './styles/checbox.module.css'

type ChecboxProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'onChange'> & {
  onChange?: (checked: boolean) => void
  children: ReactNode
}

export function Checbox({ children, className, onChange, ...inputProps }: ChecboxProps) {
  return (
    <label className={mergeClassNames(styles.Checbox, className)}>
      <input
        {...inputProps}
        className={styles.Input}
        type="checkbox"
        onChange={(event) => {
          onChange?.(event.currentTarget.checked)
        }}
      />
      <div className={styles.Indicator} aria-hidden="true" />
      <span className={styles.Label}>{children}</span>
    </label>
  )
}
