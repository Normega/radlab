// Keeps the small grey frames the tracker sees, for tuning it later. LOCAL BUILD
// ONLY: CameraScope loads this behind import.meta.env.DEV, so it is not in the
// site's build. Norm's own video only, and only in the folder he chose (see
// docs/camera-scope-handoff.md, "Raw video"). Nothing is sent anywhere.
//
// Uncompressed, because compression smears movements of a pixel or so, and the
// tracker can then be run again on exactly what it saw. One byte a pixel, frame
// after frame, no header; the times and size are in the .json beside it. To watch:
//   ffmpeg -f rawvideo -pix_fmt gray -s 640x480 -r 12 -i x.gray x.mp4

export const VIDEO_FOLDER = 'Dec2026'
const CHUNK_FRAMES = 8
const MAX_WAITING = 400e6          // bytes not yet on disk before giving up

export async function pickFolder() {
  const dir = await window.showDirectoryPicker({ id: 'camera-scope', mode: 'readwrite' })
  if (dir.name !== VIDEO_FOLDER) throw new Error(`That folder is “${dir.name}”. Video is only kept in the ${VIDEO_FOLDER} folder on the Behavioral Interoception drive.`)
  return dir
}

export async function writeFile(dir, name, data) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable()
  await out.write(data)
  await out.close()
}

export async function openRecorder(dir, name, w, h) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable()
  const size = w * h, times = []
  let buf = null, n = 0, waiting = 0, chain = Promise.resolve(), problem = null, closed = null, written = 0
  const flush = () => {
    if (!n) return
    const part = buf.subarray(0, n * size), frames = n
    buf = null; n = 0; waiting += part.length
    chain = chain.then(() => out.write(part)).then(() => { waiting -= part.length; written += frames })
      .catch(err => { problem = problem || `Video stopped: ${err?.message || err}` })
  }
  return {
    get problem() { return problem },
    push(t, gray, fw, fh) {
      if (closed || problem || fw !== w || fh !== h) return
      if (waiting > MAX_WAITING) { problem = 'Video stopped: the drive could not keep up.'; return }
      if (!buf) buf = new Uint8Array(CHUNK_FRAMES * size)
      const at = n * size
      for (let i = 0; i < size; i++) buf[at + i] = gray[i] + 0.5         // rounds; grey is never negative
      times.push(t)
      if (++n === CHUNK_FRAMES) flush()
    },
    // → what the .json needs to find and read the frames; safe to call twice
    close() {
      closed ??= (async () => {
        flush()
        await chain
        try { await out.close() } catch (err) { problem = problem || `Video was not saved: ${err?.message || err}` }
        return { file: name, format: 'gray8', w, h, frames: written, t: times.slice(0, written), problem }
      })()
      return closed
    },
  }
}
