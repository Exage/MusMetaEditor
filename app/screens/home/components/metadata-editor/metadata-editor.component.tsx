'use client'

import type { TrackReadItem } from '../../home.types'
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
  isSaving: boolean
  isSaveBlocked: boolean
  saveError: string | null
  isDownloading: boolean
  isDownloadBlocked: boolean
  isDownloadAllBlocked: boolean
  downloadError: string | null
  onSave: (
    trackId: string,
    fileName: string,
    metadata: TrackMetadata,
    coverOperation: AudioProcessingCoverOperation
  ) => Promise<TrackMetadata | null>
  onDownloadTrack: (trackId: string) => void
  onDownloadAllTracks: () => void
}

export function MetadataEditor({
  tracks,
  selectedTrackId,
  isSaving,
  isSaveBlocked,
  saveError,
  isDownloading,
  isDownloadBlocked,
  isDownloadAllBlocked,
  downloadError,
  onSave,
  onDownloadTrack,
  onDownloadAllTracks,
}: MetadataEditorProps) {
  const { currentTab, setCurrentTab } = useMetadataEditorHook()
  const selectedTrack = tracks.find(
    (track): track is Extract<TrackReadItem, { status: 'success' }> =>
      track.id === selectedTrackId && track.status === 'success'
  )

  return (
    <>
      <div className="bg-[#1b1a1c] p-4 rounded-3xl">
        <div className="flex gap-4 mb-4">
          <TabItem
            value="single"
            checked={currentTab === 'single'}
            onChange={(event) => setCurrentTab(event.target.value as 'album' | 'single')}
          >
            Single
          </TabItem>
          <TabItem
            value="album"
            checked={currentTab === 'album'}
            onChange={(event) => setCurrentTab(event.target.value as 'album' | 'single')}
          >
            Album
          </TabItem>
        </div>
        {currentTab === 'single' && (
          <TrackMetadataForm
            key={selectedTrack?.id}
            track={selectedTrack}
            isSaving={isSaving}
            isSaveBlocked={isSaveBlocked}
            saveError={saveError}
            onSave={onSave}
          />
        )}
        {currentTab === 'album' && <AlbumMetadataForm tracks={tracks} />}
      </div>

      {tracks.some((track) => track.status === 'success') && (
        <div className="bg-[#1b1a1c] p-4 rounded-3xl">
          <div className="flex flex-col gap-3">
            <Button
              disabled={isDownloadBlocked || selectedTrack?.editStatus !== 'modified'}
              onClick={() => selectedTrack && onDownloadTrack(selectedTrack.id)}
            >
              Download
            </Button>
            {tracks.length > 1 && (
              <Button
                disabled={isDownloadAllBlocked}
                isLoading={isDownloading}
                onClick={onDownloadAllTracks}
              >
                Download all
              </Button>
            )}
          </div>
          {downloadError && (
            <p className="mt-3 text-sm text-rose-400" role="alert">
              {downloadError}
            </p>
          )}
        </div>
      )}
    </>
  )
}
