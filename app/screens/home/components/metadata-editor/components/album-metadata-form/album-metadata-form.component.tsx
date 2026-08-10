import { type ChangeEvent, useId, useRef } from 'react'
import { Button } from '@/app/shared/components/button'
import { isNumberInputValueValid, mergeClassNames } from '@/app/shared/utils'
import { ALBUM_METADATA_FIELDS } from '../../metadata-editor.constants'
import type { AlbumMetadataField, AlbumMetadataInputValues } from '../../metadata-editor.types'
import { SvgIcon, SvgIconId } from '../../../svg-sprites'

type AlbumMetadataFormProps = {
  metadataValues: AlbumMetadataInputValues
  coverPreviewUrl: string | null
  canRemoveCover: boolean
  isDisabled: boolean
  validationError: string | null
  onMetadataChange: (field: AlbumMetadataField, value: string) => void
  onMetadataBlur: () => void
  onCoverFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveCover: () => void
}

const ALBUM_METADATA_ROW_BACKGROUNDS = {
  odd: 'bg-[#242324]',
  even: 'bg-[#1d1c1e]',
} as const

export function AlbumMetadataForm({
  metadataValues,
  coverPreviewUrl,
  canRemoveCover,
  isDisabled,
  validationError,
  onMetadataChange,
  onMetadataBlur,
  onCoverFileChange,
  onRemoveCover,
}: AlbumMetadataFormProps) {
  const inputIdPrefix = useId()
  const coverInputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl bg-indigo-800/10 flex justify-center items-center">
          {coverPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverPreviewUrl} alt="Album cover" className="size-full object-cover" />
          ) : (
            <SvgIcon className="size-[72px] text-indigo-400" id={SvgIconId.audioLines} />
          )}
        </div>

        <div className="flex flex-1 flex-col justify-end gap-2">
          <input
            ref={coverInputRef}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isDisabled}
            onChange={onCoverFileChange}
          />
          <Button
            className="w-full"
            disabled={isDisabled}
            size="small"
            onClick={() => coverInputRef.current?.click()}
          >
            {coverPreviewUrl ? 'Replace Cover' : 'Choose Cover'}
          </Button>
          <Button
            color="rose"
            size="small"
            disabled={isDisabled || !canRemoveCover}
            onClick={onRemoveCover}
          >
            Remove Cover
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2">
        {Object.entries(ALBUM_METADATA_FIELDS).map(([field, config], index, fields) => {
          const metadataField = field as AlbumMetadataField
          const background =
            index % 2 === 0
              ? ALBUM_METADATA_ROW_BACKGROUNDS.odd
              : ALBUM_METADATA_ROW_BACKGROUNDS.even
          const isFirst = index === 0
          const isLast = index === fields.length - 1
          const inputId = `${inputIdPrefix}-${metadataField}`

          return (
            <div key={metadataField} className="contents">
              <div
                className={mergeClassNames(
                  'p-2',
                  background,
                  isFirst && 'rounded-tl-2xl',
                  isLast && 'rounded-bl-2xl'
                )}
              >
                <label className="block" htmlFor={inputId}>
                  {config.label}
                </label>
              </div>
              <div
                className={mergeClassNames(
                  'w-full',
                  background,
                  isFirst && 'rounded-tr-2xl',
                  isLast && 'rounded-br-2xl'
                )}
              >
                <input
                  id={inputId}
                  className="block w-full bg-transparent p-2 outline-none disabled:opacity-60"
                  type={config.inputType}
                  min={config.inputType === 'number' ? 1 : undefined}
                  max={config.inputType === 'number' ? config.max : undefined}
                  step={config.inputType === 'number' ? 1 : undefined}
                  placeholder={config.placeholder}
                  value={metadataValues[metadataField]}
                  disabled={isDisabled}
                  onBlur={onMetadataBlur}
                  onKeyDown={(event) => {
                    if (config.inputType === 'number' && (event.key === '-' || event.key === '+')) {
                      event.preventDefault()
                    }
                  }}
                  onChange={(event) => {
                    const value = event.currentTarget.value

                    if (
                      config.inputType === 'number' &&
                      !isNumberInputValueValid(value, 1, config.max)
                    ) {
                      return
                    }

                    onMetadataChange(metadataField, value)
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {validationError && (
        <p className="text-sm text-rose-400" role="alert">
          {validationError}
        </p>
      )}
    </div>
  )
}
