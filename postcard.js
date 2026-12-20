// Sample the colour distribution at six brightness levels, independent of crop.
function palette(img) {
  const sample = document.createElement('canvas')
  sample.width = sample.height = 24
  const ctx = sample.getContext('2d')
  ctx.drawImage(img, 0, 0, 24, 24)
  const pixels = ctx.getImageData(0, 0, 24, 24).data
  const colours = []
  for (let i = 0; i < pixels.length; i += 4)
    colours.push(pixels.slice(i, i + 3))
  const light = ([r, g, b]) => r * 0.21 + g * 0.72 + b * 0.07
  colours.sort((a, b) => light(a) - light(b))
  return Array.from({ length: 6 }, (_, i) => {
    const band = colours.slice(i * 96, (i + 1) * 96)
    const average = [0, 1, 2].map((c) =>
      Math.round(band.reduce((sum, p) => sum + p[c], 0) / band.length),
    )
    return 'rgb(' + average.join(',') + ')'
  })
}

export async function postcard(photo, url) {
  const img = new Image()
  img.src = url
  await Promise.all([
    img.decode(),
    ...['52px Display', 'italic 58px Display', '22px Mono', '26px Geist'].map(
      (font) => document.fonts.load(font),
    ),
  ])
  const canvas = document.createElement('canvas')
  const height = Math.round((968 * img.naturalHeight) / img.naturalWidth)
  canvas.width = 1080
  canvas.height = height + 368
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f3eee3'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#272520'
  ctx.font = '52px Display'
  ctx.fillText('Lens of Uday', 56, 86)
  ctx.font = '22px Mono'
  ctx.textAlign = 'right'
  ctx.fillText('FRAME  /  ' + String(photo.id).padStart(3, '0'), 1024, 80)
  ctx.drawImage(img, 56, 132, 968, height)
  ctx.textAlign = 'left'
  ctx.font = 'italic 58px Display'
  ctx.fillText(photo.title, 56, height + 220, 968)
  ctx.font = '26px Geist'
  ctx.fillText('© Udaykiran Jammula', 56, height + 280)
  ctx.font = '22px Mono'
  ctx.fillText(photo.location || '@lensofuday', 56, height + 319, 540)
  palette(img).forEach((colour, i) => {
    ctx.fillStyle = colour
    ctx.fillRect(664 + 60 * i, height + 262, 60, 60)
  })
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Image encoding failed'))
        resolve(
          new File([blob], 'lens-of-uday-' + photo.id + '.jpg', {
            type: 'image/jpeg',
          }),
        )
      },
      'image/jpeg',
      0.94,
    ),
  )
}
