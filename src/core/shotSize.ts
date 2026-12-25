/** The shot sizes offered for picking. Scripts and agents may also set FS, MCU, OTS or POV. */
const SHOT_SIZES = ['EWS', 'WS', 'MS', 'CU', 'ECU']

/** Options for a shot-size select, including a current value that is not in the usual list. */
export function shotSizeOptions(current?: string): string[] {
  return current && !SHOT_SIZES.includes(current) ? [current, ...SHOT_SIZES] : SHOT_SIZES
}
