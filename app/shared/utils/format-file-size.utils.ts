export function formatFileSize(bytes: number) {
  const mb = bytes / (1024 * 1024)

  return `${mb.toFixed(1)} MB`
}
