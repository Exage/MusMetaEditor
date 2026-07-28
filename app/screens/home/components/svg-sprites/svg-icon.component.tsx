import { type ComponentPropsWithoutRef } from 'react'
import { type SvgIconId } from './svg-icon-id'

type SvgIconProps = Omit<ComponentPropsWithoutRef<'svg'>, 'children' | 'id'> & {
  id: SvgIconId
}

export function SvgIcon({ id, ...svgAttributes }: SvgIconProps) {
  return (
    <svg {...svgAttributes}>
      <use href={`#${id}`} />
    </svg>
  )
}
