'use client'

import { Container } from '@/app/shared/components/container'
import { ButtonSecondary } from '@/app/shared/components/button-secondary'
import { AppLogo } from '@/app/shared/components/logo'
import { MetadataEditor } from './components/metadata-editor'
import { SvgSprites } from './components/svg-sprites'
import { TrackReadCard } from './components/track-read-card'
import { TrackUploadInput } from './components/track-upload-input'
import { useHomeScreenHook } from './home.hook'

export function HomeScreen() {
  const {
    tracks,
    selectedTrackId,
    metadataEditorTab,
    metadataEditor,
    isRestoringTracks,
    isRestoreReloadAvailable,
    isSaving,
    isSaveBlocked,
    saveError,
    isDownloading,
    isDownloadAllBlocked,
    downloadError,
    isClearingTracks,
    removingTrackId,
    isTrackRemovalBlocked,
    isClearTracksBlocked,
    storageError,
    handleAddTracks,
    handleClearTracks,
    handleMetadataEditorTabChange,
    handleReloadPage,
    handleRemoveTrack,
    handleSelectTrack,
  } = useHomeScreenHook()
  const isBulkAlbumSyncing = metadataEditor.bulkAlbumSyncSetting !== null
  const isAlbumSyncForAllBlocked =
    isSaveBlocked ||
    isBulkAlbumSyncing ||
    tracks.filter((track) => track.status === 'success').length < 2

  return (
    <div className="flex-1 flex flex-col py-10">
      <SvgSprites />

      <Container>
        <div className="flex flex-col gap-6">
          <div className="text-center">
            <AppLogo />
          </div>
          {storageError && (
            <p
              role="alert"
              className="mx-auto w-full max-w-3xl rounded-2xl bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
            >
              {storageError}
            </p>
          )}
          {tracks.length === 0 && isRestoringTracks && (
            <div className="mx-auto flex w-full max-w-3xl flex-col items-center rounded-3xl border-2 border-dashed border-gray-700 p-8 text-center text-sm text-gray-400">
              <span>Restoring saved tracks...</span>
              {isRestoreReloadAvailable && (
                <ButtonSecondary className="mt-4" variant="warning" onClick={handleReloadPage}>
                  Reload page
                </ButtonSecondary>
              )}
            </div>
          )}
          {tracks.length === 0 && !isRestoringTracks && (
            <div className="max-w-3xl w-full mx-auto">
              <TrackUploadInput label="Select MP3 files" onFilesSelected={handleAddTracks} />
            </div>
          )}

          {tracks.length > 0 && (
            <div className="w-full grid grid-cols-[1fr_390px] gap-4">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-4">
                  <ButtonSecondary
                    variant="danger"
                    disabled={isClearTracksBlocked || isBulkAlbumSyncing}
                    onClick={handleClearTracks}
                  >
                    {isClearingTracks ? 'Clearing...' : 'Clear all tracks'}
                  </ButtonSecondary>
                  <ButtonSecondary
                    variant="accent"
                    aria-pressed={metadataEditor.allTracksUseAlbumMetadata}
                    disabled={isAlbumSyncForAllBlocked}
                    onClick={() =>
                      void metadataEditor.toggleAllTrackAlbumSyncSettings('useAlbumMetadata')
                    }
                  >
                    {metadataEditor.bulkAlbumSyncSetting === 'useAlbumMetadata'
                      ? 'Applying album metadata...'
                      : metadataEditor.allTracksUseAlbumMetadata
                        ? 'Disable album metadata for all'
                        : 'Use album metadata for all'}
                  </ButtonSecondary>
                  <ButtonSecondary
                    variant="info"
                    aria-pressed={metadataEditor.allTracksUseAlbumCover}
                    disabled={isAlbumSyncForAllBlocked}
                    onClick={() =>
                      void metadataEditor.toggleAllTrackAlbumSyncSettings('useAlbumCover')
                    }
                  >
                    {metadataEditor.bulkAlbumSyncSetting === 'useAlbumCover'
                      ? 'Applying album cover...'
                      : metadataEditor.allTracksUseAlbumCover
                        ? 'Disable album cover for all'
                        : 'Use album cover for all'}
                  </ButtonSecondary>
                </div>
                {tracks.map((track) => (
                  <TrackReadCard
                    key={track.id}
                    track={track}
                    isSelected={track.id === selectedTrackId}
                    isRemoveDisabled={isTrackRemovalBlocked || isBulkAlbumSyncing}
                    isRemoving={track.id === removingTrackId}
                    onRemove={handleRemoveTrack}
                    onSelect={handleSelectTrack}
                  />
                ))}
              </div>

              <div className="relative">
                <div className="sticky top-4 flex flex-col gap-4">
                  <TrackUploadInput
                    label="Add MP3 files"
                    disabled={isClearingTracks || Boolean(removingTrackId) || isBulkAlbumSyncing}
                    onFilesSelected={handleAddTracks}
                  />
                  <MetadataEditor
                    tracks={tracks}
                    selectedTrackId={selectedTrackId}
                    currentTab={metadataEditorTab}
                    isSaving={isSaving}
                    isSaveBlocked={isSaveBlocked || isBulkAlbumSyncing}
                    saveError={saveError}
                    isDownloading={isDownloading}
                    isDownloadAllBlocked={isDownloadAllBlocked || isBulkAlbumSyncing}
                    downloadError={downloadError}
                    editor={metadataEditor}
                    onTabChange={handleMetadataEditorTabChange}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </Container>
    </div>
  )
}
