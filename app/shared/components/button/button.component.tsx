import { type ButtonHTMLAttributes } from 'react'
import { mergeClassNames } from '@/app/shared/utils/merge-class-names.utils'

const BUTTON_COLOR_CLASSES = {
  indigo: {
    button: 'enabled:hover:[&>div]:shadow-[0_0_0_var(--color-indigo-800)]',
    content: 'border-indigo-300 shadow-[0_4px_0_var(--color-indigo-300)]',
  },
  rose: {
    button: 'enabled:hover:[&>div]:shadow-[0_0_0_var(--color-rose-300)]',
    content: 'border-rose-300 shadow-[0_4px_0_var(--color-rose-300)]',
  },
} as const

const BUTTON_SIZE_CLASSES = {
  default: 'px-6 py-2 rounded-2xl',
  small: 'px-3 py-1 rounded-xl [&>span]:text-sm',
} as const

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color' | 'size'> & {
  color?: keyof typeof BUTTON_COLOR_CLASSES
  isLoading?: boolean
  size?: keyof typeof BUTTON_SIZE_CLASSES
}

export function Button({
  className,
  color = 'indigo',
  size = 'default',
  type = 'button',
  children,
  disabled,
  isLoading = false,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={mergeClassNames(
        'w-full pb-1 cursor-not-allowed opacity-70 enabled:opacity-100 enabled:cursor-pointer enabled:hover:[&>div]:translate-y-1',
        BUTTON_COLOR_CLASSES[color].button,
        className
      )}
      type={type}
      disabled={disabled}
      aria-busy={isLoading}
      {...rest}
    >
      <div
        className={mergeClassNames(
          'relative bg-white border-2 transition-all',
          BUTTON_COLOR_CLASSES[color].content,
          BUTTON_SIZE_CLASSES[size]
        )}
      >
        {isLoading && (
          <span
            className={mergeClassNames(
              'text-zinc-900 uppercase font-black tracking-tight absolute top-1/2 left-1/2 -translate-1/2'
            )}
          >
            loading...
          </span>
        )}
        <span
          className={mergeClassNames(
            'text-zinc-900 uppercase font-black tracking-tight',
            isLoading && 'text-zinc-900/0 invisible'
          )}
        >
          {children}
        </span>
      </div>
    </button>
  )
}
