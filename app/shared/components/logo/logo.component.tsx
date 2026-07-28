import { mergeClassNames } from '@/app/shared/utils/merge-class-names.utils'

import styles from './styles/logo.module.css'

type AppLogoProps = {
  className?: string
}

const logoText = 'Music Meta Editor'

export function AppLogo({ className }: AppLogoProps) {
  return (
    <div className={mergeClassNames(styles.AppLogo, className)}>
      <span className={mergeClassNames(styles.AppLogoText)}>{logoText}</span>
    </div>
  )
}
