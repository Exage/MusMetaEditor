import { mergeClassNames } from '@/app/shared/utils/merge-class-names.utils'

import styles from './styles/logo.module.css'

type AppLogoProps = {
  className?: string
}

export function AppLogo({ className }: AppLogoProps) {
  return <h3 className={mergeClassNames(styles.AppLogo, className)}>MME</h3>
}
