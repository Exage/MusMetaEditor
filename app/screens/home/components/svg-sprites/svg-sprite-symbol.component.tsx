import { type ComponentPropsWithoutRef, type ReactElement } from 'react'
import { type SvgIconId } from './svg-icon-id'

type SvgSpriteSymbolProps = {
  children: ReactElement<ComponentPropsWithoutRef<'svg'>, 'svg'>
  id: SvgIconId
}

export function SvgSpriteSymbol({ id, children: sourceSvg }: SvgSpriteSymbolProps) {
  const { children, fill, stroke, strokeLinecap, strokeLinejoin, strokeWidth, viewBox } =
    sourceSvg.props

  return (
    <symbol
      fill={fill}
      id={String(id)}
      stroke={stroke}
      strokeLinecap={strokeLinecap}
      strokeLinejoin={strokeLinejoin}
      strokeWidth={strokeWidth}
      viewBox={viewBox}
    >
      {children}
    </symbol>
  )
}
