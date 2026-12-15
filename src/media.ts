const formats = {
  jpg: 'image', jpeg: 'image', png: 'image',
  wav: 'audio', flac: 'audio', mp3: 'audio',
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video',
} as const

export type MediaFormat = keyof typeof formats

export type Asset = {
  [F in MediaFormat]: {
    readonly type: (typeof formats)[F]
    readonly format: F
    readonly data_base64: string
  }
}[MediaFormat]

/** Encode a Buffer or Uint8Array for JSON upload without a Node-specific dependency. */
export function asset(data: Uint8Array, format: MediaFormat): Asset {
  if (!Object.prototype.hasOwnProperty.call(formats, format)) throw new TypeError('Unsupported media format')
  if (!data.byteLength) throw new TypeError('Empty media file')
  // A multiple of three avoids base64 padding between chunks.
  const step = 3 * 8192
  const chunks: string[] = []
  for (let i = 0; i < data.length; i += step) {
    chunks.push(btoa(String.fromCharCode(...data.subarray(i, i + step))))
  }
  return { type: formats[format], format, data_base64: chunks.join('') } as Asset
}
