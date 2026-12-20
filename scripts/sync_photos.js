const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const sharp = require('sharp')
const exifr = require('exifr')

async function sync(root) {
  const file = path.join(root, 'photos.json')
  const catalog = JSON.parse(fs.readFileSync(file))
  const { photos } = catalog
  const ids = new Set(photos.map((p) => p.id))
  if (
    ids.size !== photos.length ||
    photos.some((p) => !Number.isSafeInteger(p.id))
  )
    throw Error('Invalid archive IDs')
  const dir = path.join(root, 'photos/other')
  const names = fs
    .readdirSync(dir)
    .filter((n) => /\.(avif|webp|png|jpe?g)$/i.test(n))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const hashes = new Map()
  const seen = new Set()
  const pending = []
  let next = Math.max(0, ...ids) + 1
  for (const name of names) {
    const src = 'photos/other/' + name
    const data = fs.readFileSync(path.join(root, src))
    const sha256 = createHash('sha256').update(data).digest('hex')
    if (hashes.has(sha256))
      throw Error('Duplicate: ' + src + ' and ' + hashes.get(sha256))
    hashes.set(sha256, src)
    let p =
      photos.find((p) => p.sha256 === sha256) ||
      photos.find((p) => p.src === src)
    if (!p) {
      p = { id: next++, title: path.parse(name).name }
      photos.push(p)
    }
    if (p.sha256 && p.sha256 !== sha256) throw Error('Original changed: ' + src)
    const meta = await sharp(data).metadata()
    const { width, height } = meta.autoOrient
    const ex =
      meta.exif &&
      (await exifr.parse(data, {
        pick: [
          'DateTimeOriginal',
          'FNumber',
          'ExposureTime',
          'ISO',
          'FocalLength',
        ],
        reviveValues: false,
      }))
    if (ex) {
      const {
        DateTimeOriginal: date,
        FNumber: f,
        ExposureTime: t,
        ISO,
        FocalLength: mm,
      } = ex
      if (/^\d{4}:\d\d:\d\d/.test(date))
        p.captured ??= date.slice(0, 10).replaceAll(':', '-')
      p.exif ??= [
        mm && mm + 'mm',
        f && 'f/' + f,
        t && t + 's',
        ISO && 'ISO ' + ISO,
      ]
        .filter(Boolean)
        .join(' · ')
    }
    Object.assign(p, { src, sha256, width, height })
    seen.add(p.id)
    pending.push(p)
  }
  for (const p of photos)
    if (!seen.has(p.id)) throw Error('Missing original: ' + p.src)
  const out = path.join(root, 'images')
  fs.mkdirSync(out, { recursive: true })
  for (const p of pending) {
    for (const size of [600, 1440]) {
      for (const format of ['webp', 'avif']) {
        const dest = path.join(out, p.id + '-' + size + '.' + format)
        if (fs.existsSync(dest)) continue
        await sharp(path.join(root, p.src))
          .rotate()
          .resize({ width: size, withoutEnlargement: true })
          .toFormat(format, { quality: format === 'avif' ? 62 : 86, effort: 3 })
          .toFile(dest + '.tmp')
        fs.renameSync(dest + '.tmp', dest)
      }
    }
  }
  fs.writeFileSync(file + '.tmp', JSON.stringify(catalog, null, 2) + '\n')
  fs.renameSync(file + '.tmp', file)
  fs.writeFileSync(
    path.join(root, 'SHA256SUMS'),
    photos.map((p) => p.sha256 + '  ' + p.src + '\n').join(''),
  )
  console.log(
    photos.length +
      ' unique originals, ' +
      photos.filter((p) => !p.captured).length +
      ' undated. Checksums in SHA256SUMS',
  )
}
module.exports = sync
if (require.main === module)
  sync(path.resolve(__dirname, '..')).catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
