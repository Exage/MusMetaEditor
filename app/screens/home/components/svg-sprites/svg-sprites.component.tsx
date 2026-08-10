import { SvgIconId } from './svg-icon-id'
import { SvgSpriteSymbol } from './svg-sprite-symbol.component'

export function SvgSprites() {
  return (
    <div aria-hidden="true" hidden inert style={{ display: 'none' }}>
      <svg
        aria-hidden="true"
        focusable="false"
        height="0"
        width="0"
        xmlns="http://www.w3.org/2000/svg"
      >
        <SvgSpriteSymbol id={SvgIconId.audioLines}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 10v3" />
            <path d="M6 6v11" />
            <path d="M10 3v18" />
            <path d="M14 8v7" />
            <path d="M18 5v13" />
            <path d="M22 10v3" />
          </svg>
        </SvgSpriteSymbol>

        <SvgSpriteSymbol id={SvgIconId.audioError}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="m15 9-6 6" />
            <path d="m9 9 6 6" />
          </svg>
        </SvgSpriteSymbol>
      </svg>
    </div>
  )
}
