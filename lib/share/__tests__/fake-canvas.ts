// A recording stand-in for HTMLCanvasElement + CanvasRenderingContext2D, so share renderers can be
// tested in Node. Text width is approximated from the current font size.

export interface DrawnText {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly font: string
  readonly stroke: boolean
}

export interface FakeCanvas {
  width: number
  height: number
  readonly texts: DrawnText[]
  getContext(type: '2d'): CanvasRenderingContext2D
  toBlob(callback: (blob: Blob | null) => void, type?: string): void
}

const fontSize = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10)

export function createFakeCanvas(options: { failBlob?: boolean } = {}): FakeCanvas {
  const texts: DrawnText[] = []
  const state: Record<string, unknown> = { font: '10px sans-serif' }
  const gradient = { addColorStop: () => undefined }
  const methods: Record<string, (...args: never[]) => unknown> = {
    fillText: (text: string, x: number, y: number) => void texts.push({ text, x, y, font: String(state.font), stroke: false }),
    strokeText: (text: string, x: number, y: number) => void texts.push({ text, x, y, font: String(state.font), stroke: true }),
    measureText: (text: string) => ({ width: text.length * fontSize(String(state.font)) * 0.55 }),
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
  }
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in methods) return methods[key]
      if (key in target) return target[key]
      return () => undefined
    },
    set(target, key: string, value) {
      target[key] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D

  const canvas: FakeCanvas = {
    width: 300,
    height: 150,
    texts,
    getContext: () => ctx,
    toBlob(callback) {
      callback(options.failBlob ? null : new Blob([`png:${canvas.width}x${canvas.height}`], { type: 'image/png' }))
    },
  }
  return canvas
}

export const asCanvas = (fake: FakeCanvas) => fake as unknown as HTMLCanvasElement
