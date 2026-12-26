/** Where one rendered cut lands on a slice; `y` is negative for a cut that began on an earlier one. */
export interface WebtoonSlicePart {
  cutIndex: number
  y: number
}

export interface WebtoonSlice {
  height: number
  parts: WebtoonSlicePart[]
}

/**
 * Splits a vertical webtoon strip into upload-sized slices without ever needing the whole strip on
 * one canvas: browsers silently return blank pixels once a canvas passes ~65,000px in height.
 */
export function planWebtoonSlices(
  cuts: { height: number; gutter: number }[],
  maxSliceHeight: number,
): WebtoonSlice[] {
  const totalHeight = cuts.reduce((sum, cut) => sum + cut.height + cut.gutter, 0)
  const slices: WebtoonSlice[] = []
  for (let top = 0; top < totalHeight; top += maxSliceHeight) {
    slices.push({ height: Math.min(maxSliceHeight, totalHeight - top), parts: [] })
  }

  let cutTop = 0
  cuts.forEach((cut, cutIndex) => {
    const first = Math.floor(cutTop / maxSliceHeight)
    const last = Math.ceil((cutTop + cut.height) / maxSliceHeight)
    for (let i = first; i < last; i += 1) {
      slices[i].parts.push({ cutIndex, y: cutTop - i * maxSliceHeight })
    }
    cutTop += cut.height + cut.gutter
  })
  return slices
}
