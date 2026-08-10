import { useId } from 'react'
import { Button } from '@/app/shared/components/button'
import { Checbox } from '@/app/shared/components/checbox'
import { Input } from '@/app/shared/components/input'
import type { TrackMetadata } from '@/app/shared/interface'
import { isNumberInputValueValid, mergeClassNames } from '@/app/shared/utils'
import type { SuccessfulTrackReadItem, TrackSaveResult } from '../../../../home.types'
import type { AudioProcessingCoverOperation } from '../../../../workers/audio-processing.types'
import { ALBUM_METADATA_FIELDS, TRACK_METADATA_FIELDS } from '../../metadata-editor.constants'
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
  showAlbumSyncOptions: boolean
  useAlbumMetadata: boolean
  useAlbumCover: boolean
  albumCoverPreviewUrl: string | null
  individualCoverPreviewUrl?: string | null
  onUseAlbumMetadataChange: (checked: boolean) => void
  onUseAlbumCoverChange: (checked: boolean) => void
  onIndividualCoverChange: (
    trackId: string,
    coverOperation: Exclude<AudioProcessingCoverOperation, { mode: 'keep' }>
  ) => void
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ) => Promise<TrackSaveResult | null>
}

export function TrackMetadataForm(props: TrackMetadataFormProps) {
  const {
    track,
    isSaving,
    isSaveBlocked,
    saveError,
    showAlbumSyncOptions,
    useAlbumMetadata,
    useAlbumCover,
    albumCoverPreviewUrl,
    individualCoverPreviewUrl,
    onUseAlbumMetadataChange,
    onUseAlbumCoverChange,
    onIndividualCoverChange,
    onSave,
  } = props
  const inputIdPrefix = useId()
  const {
    fileName,
    metadataValues,
    validationError,
    coverInputRef,
    coverPreviewUrl,
    canRemoveCover,
    handleFileNameChange,
    handleMetadataChange,
    handleFieldBlur,
    handleCoverFileChange,
    handleRemoveCover,
    handleDownload,
  } = useTrackMetadataFormHook({
    track,
    isSaveBlocked,
    useAlbumMetadata,
    useAlbumCover,
    albumCoverPreviewUrl,
    individualCoverPreviewUrl,
    onIndividualCoverChange,
    onSave,
  })

  if (!track) {
    return <p className="text-sm text-zinc-400">Select a processed track to edit its metadata.</p>
  }

  return (
    <form className="flex flex-col gap-4">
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
            disabled={isSaving || isSaveBlocked || useAlbumCover}
            onChange={handleCoverFileChange}
          />

          {showAlbumSyncOptions && (
            <Checbox
              checked={useAlbumCover}
              disabled={isSaving || isSaveBlocked}
              onChange={onUseAlbumCoverChange}
            >
              Use album cover
            </Checbox>
          )}

          <Button
            className="w-full"
            disabled={isSaving || isSaveBlocked || useAlbumCover}
            size="small"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => coverInputRef.current?.click()}
          >
            {coverPreviewUrl ? 'Replace Cover' : 'Choose Cover'}
          </Button>
          <Button
            color="rose"
            size="small"
            disabled={isSaving || isSaveBlocked || useAlbumCover || !canRemoveCover}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleRemoveCover}
          >
            Remove Cover
          </Button>
        </div>
      </div>

      <Input
        id={`${inputIdPrefix}-filename-input`}
        label="filename"
        type="text"
        value={fileName}
        disabled={isSaving}
        placeholder="song.mp3"
        onChange={(event) => handleFileNameChange(event.currentTarget.value)}
        onBlur={handleFieldBlur}
      />

      {showAlbumSyncOptions && (
        <Checbox
          checked={useAlbumMetadata}
          disabled={isSaving || isSaveBlocked}
          onChange={onUseAlbumMetadataChange}
        >
          Use album metadata
        </Checbox>
      )}

      <div className="grid grid-cols-2">
        {Object.entries(TRACK_METADATA_FIELDS).map(([field, config], index, fields) => {
          const metadataField = field as TrackMetadataField
          const background =
            index % 2 === 0
              ? TRACK_METADATA_ROW_BACKGROUNDS.odd
              : TRACK_METADATA_ROW_BACKGROUNDS.even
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
                  disabled={
                    isSaving || (useAlbumMetadata && metadataField in ALBUM_METADATA_FIELDS)
                  }
                  onBlur={handleFieldBlur}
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

      <Button
        disabled={isSaveBlocked || isSaving}
        isLoading={isSaving}
        onMouseDown={(event) => event.preventDefault()}
        onClick={handleDownload}
      >
        Download
      </Button>
    </form>
  )
}
