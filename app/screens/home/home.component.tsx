'use client'

import { Container } from '@/app/shared/components/container'
import { AppLogo } from '@/app/shared/components/logo'
import { SvgSprites } from './components/svg-sprites'
import { TrackReadCard } from './components/track-read-card'
import { TrackUploadInput } from './components/track-upload-input'
import { useHomeScreenHook } from './home.hook'

export function HomeScreen() {
  const { tracks, handleAddTracks } = useHomeScreenHook()

  return (
    <div className="flex-1 flex flex-col py-10">
      <SvgSprites />

      <Container>
        <div className="flex flex-col gap-6">
          <div className="text-center">
            <AppLogo />
          </div>

          {tracks.length === 0 && (
            <div className="max-w-3xl w-full mx-auto">
              <TrackUploadInput label="Select MP3 files" onFilesSelected={handleAddTracks} />
            </div>
          )}

          {tracks.length > 0 && (
            <div className="w-full grid grid-cols-[1fr_320px] gap-4">
              <div className="flex flex-col gap-4">
                {tracks.map((track) => (
                  <TrackReadCard key={track.id} track={track} />
                ))}
              </div>

              <div className="relative">
                <div className="sticky top-4">
                  <TrackUploadInput label="Add MP3 files" onFilesSelected={handleAddTracks} />
                </div>
              </div>
            </div>
          )}
        </div>
      </Container>
    </div>
  )
}
