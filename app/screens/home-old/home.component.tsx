'use client'

import { ButtonSecondary } from '@/app/shared/components/button-secondary'
import { Container } from '@/app/shared/components/container'
import { TrackCard } from './components/track-card'
import { TrackCoverEditor } from './components/track-cover-editor'
import { UploadTrack } from './components/upload-track'
import { useHomeScreenHook } from './home.hook'

export function HomeScreenOld() {
  const {
    albumMetadataMode,
    batchAlbumArtist,
    batchAlbumTitle,
    batchCover,
    batchCoverInputRef,
    batchError,
    batchYear,
    canSave,
    coverMode,
    inputRef,
    isSaving,
    processingProgress,
    tracks,
    workerPocAudioFile,
    workerPocCoverDescription,
    workerPocCoverFile,
    workerPocDownloadLabel,
    workerPocError,
    workerPocIncludeV24,
    workerPocIsRunning,
    workerPocProgressLabel,
    workerPocReport,
    handleBatchCoverFileChange,
    handleBatchCoverRemove,
    handleCancelProcessing,
    handleCoverModeChange,
    handleFileChange,
    handleTrackClear,
    handleTrackEditToggle,
    handleTrackMetadataCancel,
    handleTrackMetadataChange,
    handleTrackReorder,
    handleTracksSave,
    handleWorkerPocAudioFileChange,
    handleWorkerPocCancel,
    handleWorkerPocCoverFileChange,
    handleWorkerPocDownload,
    handleWorkerPocRun,
    setAlbumMetadataMode,
    setBatchAlbumArtist,
    setBatchAlbumTitle,
    setWorkerPocCoverDescription,
    setWorkerPocIncludeV24,
    setBatchYear,
  } = useHomeScreenHook()

  return (
    <Container>
      <div className="py-10">
        <div className="flex flex-col gap-6">
          <section className="rounded-3xl border border-sky-500/40 bg-sky-500/5 p-4">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold text-sky-100">Worker POC: mp3tag.js</h2>
                <p className="text-sm text-sky-200/80">
                  This proof of concept runs in a dedicated Web Worker and keeps the current
                  API-based flow untouched.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm text-sky-100">
                  <span>Source MP3</span>
                  <input
                    accept=".mp3,audio/mpeg"
                    type="file"
                    onChange={handleWorkerPocAudioFileChange}
                  />
                  <span className="text-xs text-sky-200/70">
                    {workerPocAudioFile
                      ? `${workerPocAudioFile.name} (${workerPocAudioFile.size} bytes)`
                      : 'Pick an MP3 with ID3v2.3 or ID3v2.4 tags'}
                  </span>
                </label>

                <label className="flex flex-col gap-2 text-sm text-sky-100">
                  <span>Replacement cover (optional)</span>
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    type="file"
                    onChange={handleWorkerPocCoverFileChange}
                  />
                  <span className="text-xs text-sky-200/70">
                    {workerPocCoverFile
                      ? `${workerPocCoverFile.name} (${workerPocCoverFile.type || 'unknown type'})`
                      : 'Use this to test the replace cover scenario'}
                  </span>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
                <label className="flex flex-col gap-2 text-sm text-sky-100">
                  <span>Replacement cover description</span>
                  <input
                    type="text"
                    value={workerPocCoverDescription}
                    onChange={(event) => setWorkerPocCoverDescription(event.currentTarget.value)}
                    className="rounded-2xl border border-sky-400/30 bg-slate-950/60 px-3 py-2 outline-none"
                  />
                </label>

                <label className="flex items-center gap-2 text-sm text-sky-100">
                  <input
                    type="checkbox"
                    checked={workerPocIncludeV24}
                    onChange={(event) => setWorkerPocIncludeV24(event.currentTarget.checked)}
                  />
                  Also verify ID3v2.4 output
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <ButtonSecondary
                  variant="info"
                  disabled={!workerPocAudioFile || workerPocIsRunning}
                  onClick={handleWorkerPocRun}
                >
                  {workerPocIsRunning ? 'Running worker POC...' : 'Run worker POC'}
                </ButtonSecondary>
                <ButtonSecondary
                  variant="warning"
                  disabled={!workerPocIsRunning}
                  onClick={handleWorkerPocCancel}
                >
                  Cancel worker
                </ButtonSecondary>
                <ButtonSecondary
                  variant="secondary"
                  disabled={!workerPocDownloadLabel}
                  onClick={handleWorkerPocDownload}
                >
                  Download output sample
                </ButtonSecondary>
              </div>

              {workerPocProgressLabel && (
                <p className="text-sm text-sky-200/80">{workerPocProgressLabel}</p>
              )}

              {workerPocError && <p className="text-sm text-rose-400">{workerPocError}</p>}

              {workerPocReport && (
                <div className="flex flex-col gap-3 rounded-3xl border border-sky-400/20 bg-slate-950/60 p-4">
                  <div className="flex flex-col gap-1 text-sm text-sky-100">
                    <p>Input ID3 version: {workerPocReport.inputVersion}</p>
                    <p>Input cover: {workerPocReport.inputCoverLabel}</p>
                    {workerPocDownloadLabel && <p>Saved sample: {workerPocDownloadLabel}</p>}
                  </div>

                  <div className="flex flex-col gap-4">
                    {workerPocReport.scenarios.map((scenario) => (
                      <div
                        key={scenario.label}
                        className="rounded-2xl border border-sky-400/20 p-3"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <h3 className="text-sm font-medium text-sky-100">{scenario.label}</h3>
                          <span
                            className={
                              scenario.passed
                                ? 'text-emerald-400 text-sm'
                                : 'text-amber-300 text-sm'
                            }
                          >
                            {scenario.passed ? 'passed' : 'needs review'}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-col gap-2">
                          {scenario.checks.map((check) => (
                            <div key={check.label} className="text-sm text-sky-100/90">
                              <span className={check.passed ? 'text-emerald-400' : 'text-rose-400'}>
                                {check.passed ? 'OK' : 'FAIL'}
                              </span>{' '}
                              {check.label}: {check.details}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {tracks.length === 0 && (
            <UploadTrack inputId="music_uploader" label="upload your tracks" />
          )}

          {tracks.length > 0 && (
            <>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 rounded-3xl border border-gray-500 p-4">
                  {tracks.length > 1 && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-400">Cover mode</span>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="coverMode"
                          checked={coverMode === 'keep-per-track'}
                          onChange={() => handleCoverModeChange('keep-per-track')}
                        />
                        Keep per track
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="coverMode"
                          checked={coverMode === 'replace-all'}
                          onChange={() => handleCoverModeChange('replace-all')}
                        />
                        Replace all
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="coverMode"
                          checked={coverMode === 'remove-all'}
                          onChange={() => handleCoverModeChange('remove-all')}
                        />
                        Remove all
                      </label>
                    </div>
                  )}

                  {coverMode === 'replace-all' && (
                    <div className="flex flex-col gap-3">
                      <p className="text-sm text-gray-400">Replace cover for all tracks</p>
                      <TrackCoverEditor
                        cover={batchCover ?? undefined}
                        onAddClick={() => batchCoverInputRef.current?.click()}
                        onRemove={handleBatchCoverRemove}
                      />
                    </div>
                  )}

                  {tracks.length > 1 && (
                    <>
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-gray-400">Album metadata</span>
                        <label className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="albumMetadataMode"
                            checked={albumMetadataMode === 'per-track'}
                            onChange={() => setAlbumMetadataMode('per-track')}
                          />
                          Per track
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="albumMetadataMode"
                            checked={albumMetadataMode === 'all-tracks'}
                            onChange={() => setAlbumMetadataMode('all-tracks')}
                          />
                          Same for all tracks
                        </label>
                      </div>

                      {albumMetadataMode === 'all-tracks' && (
                        <div className="flex flex-col gap-3">
                          <p className="text-sm text-gray-400">
                            Set Album Title, Album Artist and Year for all tracks
                          </p>
                          <div className="grid grid-cols-2 border border-gray-500 rounded-2xl">
                            <div className="border-r border-r-gray-500 border-b border-b-gray-500 p-2">
                              <h3>Album Title</h3>
                            </div>
                            <div className="border-b border-b-gray-500">
                              <input
                                type="text"
                                value={batchAlbumTitle}
                                onChange={(event) => setBatchAlbumTitle(event.currentTarget.value)}
                                className="w-full p-2 outline-none"
                              />
                            </div>
                            <div className="border-r border-r-gray-500 border-b border-b-gray-500 p-2">
                              <h3>Album Artist</h3>
                            </div>
                            <div className="border-b border-b-gray-500">
                              <input
                                type="text"
                                value={batchAlbumArtist}
                                onChange={(event) => setBatchAlbumArtist(event.currentTarget.value)}
                                className="w-full p-2 outline-none"
                              />
                            </div>
                            <div className="border-r border-r-gray-500 p-2">
                              <h3>Year</h3>
                            </div>
                            <div>
                              <input
                                type="text"
                                value={batchYear}
                                onChange={(event) => setBatchYear(event.currentTarget.value)}
                                className="w-full p-2 outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {batchError && <p className="text-sm text-rose-400">{batchError}</p>}

                {processingProgress && (
                  <div className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-3">
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-sm text-fuchsia-200">
                        {processingProgress.phase === 'read' ? 'Reading' : 'Saving'}{' '}
                        {processingProgress.current} of {processingProgress.total}
                      </p>
                      <ButtonSecondary variant="warning" onClick={handleCancelProcessing}>
                        Cancel
                      </ButtonSecondary>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  {tracks.map((track, index) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      index={index}
                      coverMode={coverMode}
                      albumMetadataMode={albumMetadataMode}
                      trackCount={tracks.length}
                      onClear={handleTrackClear}
                      onEditToggle={handleTrackEditToggle}
                      onMetadataCancel={handleTrackMetadataCancel}
                      onMetadataChange={handleTrackMetadataChange}
                      onReorder={handleTrackReorder}
                    />
                  ))}
                </div>

                <div className="flex flex-col gap-4">
                  <UploadTrack
                    inputId="music_uploader"
                    label="add more tracks"
                    className="flex justify-center py-6 rounded-3xl bg-fuchsia-500/5"
                  />

                  <div className="flex gap-4 justify-end">
                    <ButtonSecondary
                      variant="primary"
                      disabled={!canSave || isSaving || processingProgress !== null}
                      onClick={handleTracksSave}
                    >
                      {processingProgress?.phase === 'write'
                        ? `Saving ${processingProgress.current} of ${processingProgress.total}...`
                        : isSaving
                          ? 'Saving...'
                          : 'Save'}
                    </ButtonSecondary>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <input
        id="music_uploader"
        ref={inputRef}
        accept=".mp3,audio/mpeg"
        name="file"
        type="file"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={batchCoverInputRef}
        accept="image/jpeg,image/png,image/webp"
        type="file"
        onChange={handleBatchCoverFileChange}
        className="hidden"
      />
    </Container>
  )
}
