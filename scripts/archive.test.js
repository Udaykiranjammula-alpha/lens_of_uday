const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const sharp = require('sharp')
const sync = require('./sync_photos.js')

test('preserve curation and stable links across rename, additions and repeated sync', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lou-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = path.join(root, 'photos/other')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(root, 'photos.json')
  const original = {
    id: 31,
    src: 'photos/other/post2.jpg',
    title: 'The crossing',
    story: 'A field',
    collection: 'crossing',
  }
  fs.writeFileSync(file, JSON.stringify({ photos: [original] }))
  const make = (color) =>
    sharp({ create: { width: 30, height: 20, channels: 3, background: color } })
  await make('red')
    .jpeg()
    .toFile(dir + '/post2.jpg')
  await sync(root)
  fs.renameSync(dir + '/post2.jpg', dir + '/moved.jpg')
  await make('blue')
    .withExif({ IFD2: { DateTimeOriginal: '2026:04:12 13:00:00' } })
    .jpeg()
    .toFile(dir + '/a.jpg')
  await sync(root)
  const result = fs.readFileSync(file, 'utf8')
  const [a, b] = JSON.parse(result).photos
  assert.equal(a.id, 31)
  assert.equal(a.story, original.story)
  assert.equal(a.title, original.title)
  assert.equal(a.collection, 'crossing')
  assert.equal(a.src, 'photos/other/moved.jpg')
  assert.equal(a.captured, undefined)
  assert.equal(b.captured, '2026-04-12')
  assert.equal(b.id, 32)
  await sync(root)
  assert.equal(fs.readFileSync(file, 'utf8'), result)
  fs.copyFileSync(dir + '/a.jpg', dir + '/b.jpg')
  await assert.rejects(sync(root), /Duplicate/)
  fs.unlinkSync(dir + '/b.jpg')
  fs.unlinkSync(dir + '/a.jpg')
  await assert.rejects(sync(root), /Missing/)
  await make('green')
    .jpeg()
    .toFile(dir + '/a.jpg')
  await assert.rejects(sync(root), /Original changed/)
  assert.equal(fs.readFileSync(file, 'utf8'), result)
})
