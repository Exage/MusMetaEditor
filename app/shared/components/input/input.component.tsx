import type { InputHTMLAttributes } from 'react'
import { mergeClassNames } from '@/app/shared/utils/merge-class-names.utils'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
}

export function Input({ label, className, id, ...props }: InputProps) {
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="pb-1 text-sm">
        {label}
      </label>
      <input
        id={id}
        className={mergeClassNames(
          'rounded-2xl border-2 border-[#242324] px-3 py-2 outline-none transition-colors focus:border-[#b4adb4] disabled:opacity-60',
          className
        )}
        {...props}
      />
    </div>
  )
}
