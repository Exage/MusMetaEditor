export function isNumberInputValueValid(value: string, min: number, max?: number) {
  return (
    !/[+-]/.test(value) &&
    (value === '' || (Number(value) >= min && (max === undefined || Number(value) <= max)))
  )
}
