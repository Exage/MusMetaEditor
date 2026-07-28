import { Button } from '@/app/shared/components/button'
import { Input } from '@/app/shared/components/input'
import type { TrackMetadata } from '@/app/shared/interface'
import { isNumberInputValueValid, mergeClassNames } from '@/app/shared/utils'
import type { SuccessfulTrackReadItem } from '../../../../home.types'
import type { AudioProcessingCoverOperation } from '../../../../workers/audio-processing.types'
import { TRACK_METADATA_FIELDS } from '../../metadata-editor.constants'
import type { TrackMetadataField } from '../../metadata-editor.types'
import { useTrackMetadataFormHook } from './track-metadata-form.hook'
import { SvgIcon, SvgIconId } from '../../../svg-sprites'

const TRACK_METADATA_ROW_BACKGROUNDS = {
  odd: 'bg-[#242324]',
  even: 'bg-[#1d1c1e]',
} as const

type TrackMetadataFormProps = {
  track: SuccessfulTrackReadItem | undefined
  isSaving: boolean
  isSaveBlocked: boolean
  saveError: string | null
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation
  ) => Promise<TrackMetadata | null>
  onDownloadTrack: (trackId: string) => void
}

export function TrackMetadataForm(props: TrackMetadataFormProps) {
  const { track, isSaving, isSaveBlocked, saveError, onSave, onDownloadTrack } = props
  const {
    fileName,
    metadataValues,
    validationError,
    isDirty,
    coverInputRef,
    coverPreviewUrl,
    canRemoveCover,
    handleFileNameChange,
    handleMetadataChange,
    handleCoverFileChange,
    handleRemoveCover,
    handleSubmit,
  } = useTrackMetadataFormHook({ track, onSave })

  if (!track) {
    return <p className="text-sm text-zinc-400">Select a processed track to edit its metadata.</p>
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div className="flex gap-3">
        <div className="size-[140px] shrink-0 overflow-hidden rounded-2xl bg-indigo-800/10 flex justify-center items-center">
          {coverPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverPreviewUrl} alt="Track cover" className="size-full object-cover" />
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
            disabled={isSaving || isSaveBlocked}
            onChange={handleCoverFileChange}
          />
          <Button
            className="w-full"
            disabled={isSaving || isSaveBlocked}
            size="small"
            onClick={() => coverInputRef.current?.click()}
          >
            {coverPreviewUrl ? 'Replace Cover' : 'Choose Cover'}
          </Button>
          <Button
            color="rose"
            size="small"
            disabled={isSaving || isSaveBlocked || !canRemoveCover}
            onClick={handleRemoveCover}
          >
            Remove Cover
          </Button>
        </div>
      </div>

      <Input
        id="track-metadata-editor-filename-input"
        label="filename"
        type="text"
        value={fileName}
        disabled={isSaving}
        placeholder="song.mp3"
        onChange={(event) => handleFileNameChange(event.currentTarget.value)}
      />

      <div className="grid grid-cols-2">
        {Object.entries(TRACK_METADATA_FIELDS).map(([field, config], index, fields) => {
          const metadataField = field as TrackMetadataField
          const background =
            index % 2 === 0
              ? TRACK_METADATA_ROW_BACKGROUNDS.odd
              : TRACK_METADATA_ROW_BACKGROUNDS.even
          const isFirst = index === 0
          const isLast = index === fields.length - 1
          const inputId = `track-metadata-editor-${metadataField}`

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
                  disabled={isSaving}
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

                    handleMetadataChange(metadataField, value)
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {(validationError || saveError) && (
        <p className="text-sm text-rose-400" role="alert">
          {validationError || saveError}
        </p>
      )}

      <Button type="submit" disabled={isSaveBlocked || isSaving || !isDirty} isLoading={isSaving}>
        Save
      </Button>
      <Button
        disabled={isSaveBlocked || isSaving || isDirty}
        onClick={() => onDownloadTrack(track.id)}
      >
        Download
      </Button>
    </form>
  )
}
