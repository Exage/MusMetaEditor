import { mergeClassNames } from '@/app/shared/utils'
import { ChangeEvent, ReactNode } from 'react'

interface IProps {
  value: string
  checked: boolean
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  children: ReactNode
}

export function TabItem(props: IProps) {
  const { value, checked, onChange, children } = props

  return (
    <label>
      <span
        className={mergeClassNames(
          'relative text-sm uppercase font-bold cursor-pointer transition-colors duration-200 text-white/50 hover:text-white after:absolute after:top-full after:left-0 after:bg-indigo-300/0 after:w-full after:h-0.5 after:transition-colors',
          checked && 'text-white after:bg-indigo-300'
        )}
      >
        {children}
      </span>
      <input
        className="hidden"
        type="radio"
        name="maetadata-editor-tabs"
        value={value}
        checked={checked}
        onChange={onChange}
      />
    </label>
  )
}
