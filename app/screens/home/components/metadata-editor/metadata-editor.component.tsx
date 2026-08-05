'use client'

import type { TrackBatchUpdate, TrackReadItem, TrackSaveResult } from '../../home.types'
import type { TrackMetadata } from '@/app/shared/interface'
import { TrackMetadataForm } from './components/track-metadata-form'
import { AlbumMetadataForm } from './components/album-metadata-form'
import { Button } from '@/app/shared/components/button'
import type { AudioProcessingCoverOperation } from '../../workers/audio-processing.types'
import { useMetadataEditorHook } from './metadata-editor.hook'
import { TabItem } from './components/tab-item'

type MetadataEditorProps = {
  tracks: TrackReadItem[]
  selectedTrackId: string | null
  currentTab: 'single' | 'album'
  isSaving: boolean
  isSaveBlocked: boolean
  saveError: string | null
  isDownloading: boolean
  isDownloadAllBlocked: boolean
  downloadError: string | null
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation,
    downloadAfterSave: boolean
  ) => Promise<TrackSaveResult | null>
  onDownloadAllTracks: (updates: TrackBatchUpdate[]) => Promise<void>
  onTabChange: (tab: 'single' | 'album') => void
}

export function MetadataEditor({
  tracks,
  selectedTrackId,
  currentTab,
  isSaving,
  isSaveBlocked,
  saveError,
  isDownloading,
  isDownloadAllBlocked,
  downloadError,
  onSave,
  onDownloadAllTracks,
  onTabChange,
}: MetadataEditorProps) {
  const {
    albumMetadataValues,
    albumCoverPreviewUrl,
    individualCoverPreviewUrls,
    albumValidationError,
    batchValidationError,
    getTrackAlbumSyncSettings,
    setTrackAlbumSyncSetting,
    handleIndividualCoverChange,
    handleAlbumMetadataChange,
    handleAlbumMetadataBlur,
    handleAlbumCoverFileChange,
    handleRemoveAlbumCover,
    handleSaveTrack,
    handleDownloadAllTracks,
  } = useMetadataEditorHook({
    tracks,
    onSave,
    onDownloadAllTracks,
  })
  const successfulTracks = tracks.filter(
    (track): track is Extract<TrackReadItem, { status: 'success' }> => track.status === 'success'
  )
  const hasMultipleTracks = tracks.length > 1
  const hasSelectedTrack = successfulTracks.some((track) => track.id === selectedTrackId)

  return (
    <>
      <div className="bg-[#1b1a1c] p-4 rounded-3xl">
        {hasMultipleTracks && (
          <div className="flex gap-4 mb-4">
            <TabItem
              value="single"
              checked={currentTab === 'single'}
              onChange={(event) => onTabChange(event.target.value as 'album' | 'single')}
            >
              Single
            </TabItem>
            <TabItem
              value="album"
              checked={currentTab === 'album'}
              onChange={(event) => onTabChange(event.target.value as 'album' | 'single')}
            >
              Album
            </TabItem>
          </div>
        )}
        <div hidden={hasMultipleTracks && currentTab !== 'single'}>
          {!hasSelectedTrack && (
            <p className="text-sm text-zinc-400">Select a processed track to edit its metadata.</p>
          )}
          {successfulTracks.map((track) => {
            const syncSettings = getTrackAlbumSyncSettings(track.id)

            return (
              <div key={track.id} hidden={track.id !== selectedTrackId}>
                <TrackMetadataForm
                  track={track}
                  isSaving={isSaving}
                  isSaveBlocked={isSaveBlocked}
                  saveError={track.id === selectedTrackId ? saveError : null}
                  showAlbumSyncOptions={hasMultipleTracks}
                  useAlbumMetadata={syncSettings.useAlbumMetadata}
                  useAlbumCover={syncSettings.useAlbumCover}
                  albumCoverPreviewUrl={albumCoverPreviewUrl}
                  individualCoverPreviewUrl={individualCoverPreviewUrls[track.id]}
                  onUseAlbumMetadataChange={(checked) =>
                    setTrackAlbumSyncSetting(track.id, 'useAlbumMetadata', checked)
                  }
                  onUseAlbumCoverChange={(checked) =>
                    setTrackAlbumSyncSetting(track.id, 'useAlbumCover', checked)
                  }
                  onIndividualCoverChange={handleIndividualCoverChange}
                  onSave={handleSaveTrack}
                />
              </div>
            )
          })}
        </div>
        <div hidden={!hasMultipleTracks || currentTab !== 'album'}>
          <AlbumMetadataForm
            metadataValues={albumMetadataValues}
            coverPreviewUrl={albumCoverPreviewUrl}
            canRemoveCover={Boolean(albumCoverPreviewUrl)}
            isDisabled={isSaveBlocked || isSaving || isDownloading}
            validationError={albumValidationError}
            onMetadataChange={handleAlbumMetadataChange}
            onMetadataBlur={handleAlbumMetadataBlur}
            onCoverFileChange={handleAlbumCoverFileChange}
            onRemoveCover={handleRemoveAlbumCover}
          />
        </div>
      </div>

      {tracks.length > 1 && tracks.some((track) => track.status === 'success') && (
        <div className="bg-[#1b1a1c] p-4 rounded-3xl">
          <Button
            disabled={isDownloadAllBlocked}
            isLoading={isDownloading}
            onClick={() => void handleDownloadAllTracks()}
          >
            Download all
          </Button>
          {downloadError && (
            <p className="mt-3 text-sm text-rose-400" role="alert">
              {downloadError}
            </p>
          )}
          {batchValidationError && (
            <p className="mt-3 text-sm text-rose-400" role="alert">
              {batchValidationError}
            </p>
          )}
        </div>
      )}
    </>
  )
}
