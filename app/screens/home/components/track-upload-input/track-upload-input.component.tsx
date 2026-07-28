import { mergeClassNames } from '@/app/shared/utils'
import { SUPPORTED_AUDIO_FORMATS } from '@/app/shared/constants'

const AUDIO_FILE_ACCEPT = [
  ...SUPPORTED_AUDIO_FORMATS.mp3.extensions.map((ext) => `.${ext}`),
  ...SUPPORTED_AUDIO_FORMATS.mp3.mimeTypes,
].join(',')

type TrackUploadInputProps = {
  label: string
  className?: string
  onFilesSelected: (files: FileList) => void
}

export function TrackUploadInput({ label, className, onFilesSelected }: TrackUploadInputProps) {
  return (
    <label
      className={mergeClassNames(
        'flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-gray-500 p-8 hover:border-gray-400',
        className
      )}
    >
      <span className="text-sm text-gray-400">{label}</span>
      <input
        accept={AUDIO_FILE_ACCEPT}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          const fileList = event.currentTarget.files

          if (fileList?.length) {
            onFilesSelected(fileList)
          }

          event.currentTarget.value = ''
        }}
      />
    </label>
  )
}
