export function truncateMiddle(value: string, charactersPerSide: number): string {
  if (!Number.isInteger(charactersPerSide) || charactersPerSide < 0) {
    throw new RangeError('charactersPerSide must be a non-negative integer')
  }

  const characters = Array.from(value)

  if (characters.length <= charactersPerSide * 2) {
    return value
  }

  if (charactersPerSide === 0) {
    return '...'
  }

  return `${characters.slice(0, charactersPerSide).join('')}...${characters
    .slice(-charactersPerSide)
    .join('')}`
}
