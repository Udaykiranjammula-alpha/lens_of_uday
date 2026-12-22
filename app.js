const $ = (s) => document.querySelector(s)
const chapters = [
  [
    'storm',
    'Before the Storm',
    2,
    'On the road into the village, the clouds gather first.',
  ],
  [
    'green',
    'The Green Silence',
    6,
    'Between the palms and the hills, fields stretch to the edge of the village.',
  ],
  [
    'crossing',
    'Passing Through',
    23,
    'A line of red carriages cuts across the green. Roads and wires trace other paths through the fields.',
  ],
  [
    'gold',
    'The Golden Hour',
    12,
    'For a few minutes the hills turn to silhouettes and the sky catches fire.',
  ],
  [
    'night',
    'When Light Disappears',
    44,
    'The last pink fades above the trees. Only the outline of the village remains.',
  ],
]
const pad = (n) => String(n).padStart(2, '0')
const image = (p, w = 1440, type = 'webp') =>
  'images/' + p.id + '-' + w + '.' + type
// The score is fetched only after a visitor enables it.
function soundtrack(button, loop, position, isPlaying = () => true) {
  const track = new Audio()
  track.preload = 'none'
  track.loop = loop
  track.volume = 0.55
  let enabled = false
  function stop() {
    track.pause()
    button.setAttribute('aria-pressed', 'false')
    enabled = false
  }
  function sync(running = true) {
    if (!enabled) return
    if (!running) {
      track.pause()
      return
    }
    if (position) track.currentTime = position()
    track.play().catch((error) => {
      if (error.name === 'AbortError') return
      stop()
      button.title = 'Sound unavailable. Tap to retry.'
    })
  }
  button.onclick = () => {
    if (enabled) {
      stop()
      return
    }
    if (!isPlaying()) return
    if (!track.src) track.src = 'assets/afterlight.mp3'
    enabled = true
    button.setAttribute('aria-pressed', 'true')
    sync()
  }
  return { stop, sync }
}
const museumSound = soundtrack($('#viewer .sound'), true)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const viewer = $('#viewer'),
  full = $('#full'),
  canvas = $('canvas'),
  stage = $('#stage')
let photos = [],
  list = [],
  saved = new Set(),
  chapter = -1,
  previewId,
  current,
  origin,
  timer,
  scene
let museum = false,
  lens = false,
  zoom = 1,
  x = 0,
  y = 0,
  dragging,
  generation = 0
try {
  saved = new Set(JSON.parse(localStorage.getItem('lou:saved') || '[]'))
} catch {}
// Keep icon geometry local so controls also work in the offline archive.
const glyphs = {
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  museum: 'M2 9 12 3l10 6H2Zm3 3v6m5-6v6m4-6v6m5-6v6M3 21h18',
  play: 'M6 4 20 12 6 20Z',
  pause: 'M8 4v16M16 4v16',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  zoom: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5M7 10.5h7m-3.5-3.5v7',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  fit: 'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  share: 'M12 15V3M7 8l5-5 5 5M6 11H4v10h16V11h-2',
  print: 'M2 5h20v14H2zm1 12 6-6 4 4 3-3 5 5M15 9h1',
  card: 'M2 5h20v14H2zm11 3v8M5 10h5m-5 4h4m7-6h3v3h-3z',
}
function control(selector, icon, label) {
  const button = $(selector)
  if (button.dataset.icon === icon && button.textContent === label) return
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', glyphs[icon])
  svg.append(path)
  button.dataset.icon = icon
  button.replaceChildren(svg, element('span', label))
}
control('#share', 'share', 'Share')
control('#favorites', 'bookmark', 'Saved')
control('#postcard', 'card', 'Postcard')
control('.archiveModes .openTable', 'grid', 'Light table')
control('.archiveModes [data-mode="museum"]', 'museum', 'Museum')
control('.archiveModes [data-mode="cinema"]', 'play', 'Slideshow')
control('#download', 'download', 'Keep offline')
const byId = (id) => photos.find((p) => p.id === Number(id))
function element(tag, text, cls) {
  const node = document.createElement(tag)
  node.textContent = text
  if (cls) node.className = cls
  return node
}
// The introduction and chapter pages share one stage.
const portrait = matchMedia('(orientation: portrait)')
const coverIds = [
  [2, 4],
  [6, 9],
  [23, 25],
  [16, 16],
  [44, 43],
]
function currentCover() {
  return byId(
    previewId ??
      (chapter < 0 ? 16 : coverIds[chapter][Number(portrait.matches)]),
  )
}
const lighting = $('#lighting')
function reflectLighting() {
  const night = document.documentElement.classList.contains('night')
  lighting.setAttribute('aria-pressed', night)
  lighting.title = night ? 'Switch to light mode' : 'Switch to dark mode'
  $('meta[name=theme-color]').content = night ? '#0c0d0e' : '#f6f1e8'
}
reflectLighting()
lighting.onclick = () => {
  const night = document.documentElement.classList.toggle('night')
  reflectLighting()
  try {
    localStorage.setItem('lou:night', String(night))
  } catch {}
}
// Only the prologue changes mood. Chapter links always start the same story.
const skyChoices = $('#skyChoices')
function setScene(slug) {
  $('#home').dataset.scene = slug
  $('#land').style.setProperty('--focus', slug === 'gold' ? '94%' : '50%')
  for (const path of document.querySelectorAll('.chapterMark path'))
    path.toggleAttribute('hidden', path.dataset.scene !== slug)
}
function pickSky(choice) {
  const slug = choice.dataset.light
  for (const button of skyChoices.children)
    button.setAttribute('aria-pressed', String(button === choice))
  setScene(slug)
  const index = chapters.findIndex(([key]) => key === slug)
  showCoverPhoto(coverIds[index][Number(portrait.matches)])
}
for (const choice of skyChoices.children) choice.onclick = () => pickSky(choice)
skyChoices.onkeydown = (event) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const choices = [...skyChoices.children]
  const offset = event.key === 'ArrowRight' ? 1 : -1
  const next =
    choices[
      (choices.indexOf(event.target) + offset + choices.length) % choices.length
    ]
  next.focus({ preventScroll: true })
  pickSky(next)
}
function showCoverPhoto(id) {
  previewId = id
  const photo = currentCover()
  const previous = $('#land img:last-child')
  const src = image(photo)
  for (const button of $('#filmstrip').children)
    button.setAttribute(
      'aria-pressed',
      String(Number(button.dataset.id) === photo.id),
    )
  if (previous.getAttribute('src') === src) {
    previous.alt = photo.alt || photo.title
    return
  }
  const next = new Image()
  next.alt = photo.alt || photo.title
  next.onload = () => {
    next.onload = next.onerror = null
    if (photo !== currentCover()) return
    const land = $('#land')
    const old = land.querySelector('img:last-child')
    next.style.setProperty('--focus', land.style.getPropertyValue('--focus'))
    land.replaceChildren(next)
    if (!reduced.matches && old?.naturalWidth) {
      old.alt = ''
      land.prepend(old)
      old.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 550,
        easing: 'ease-in-out',
      }).onfinish = () => old.remove()
    }
  }
  next.onerror = () => {
    if (photo !== currentCover()) return
    next.onerror = null
    next.src = image(photo, 600)
  }
  next.src = src
}
function cover(index) {
  chapter = index
  const story = index >= 0
  const [slug, title, , note] = chapters[index] || [
    'gold',
    'Gaddamunugu',
    null,
    'A village through my eyes',
  ]
  $('#home').classList.toggle('inStory', story)
  if (story) setScene(slug)
  $('#sceneLabel').textContent = story
    ? 'Chapter ' + pad(index + 1) + ' / 05'
    : 'Andhra Pradesh · India'
  const heading = $('#chapterTitle')
  heading.textContent = title
  if (story) {
    const words = title.split(' ')
    const last = words.pop()
    heading.replaceChildren(words.join(' ') + ' ', element('em', last))
    showStudy(index)
  }
  $('#coverNote').textContent = note
  $('#feature span').textContent = story
    ? 'View collection'
    : 'Begin the journey'
  $('#feature').href = story ? '#collection/' + slug : '#story/storm'
  $('#watch').hidden = story
  $('#chapterIndex').hidden = !story
  $('.storyControls').hidden = !story
  skyChoices.hidden = story
  $('#scrollCue').hidden = $('#author').hidden = story
  $('#filmstrip').replaceChildren()
  if (story) {
    for (const id of studies[index]) {
      const photo = byId(id)
      if (!photo) continue
      const button = element('button', '')
      button.dataset.id = id
      const thumb = new Image()
      thumb.src = image(photo, 600)
      thumb.alt = photo.title
      button.append(thumb)
      button.onclick = () => showCoverPhoto(id)
      $('#filmstrip').append(button)
    }
    for (const [i, link] of [...$('.storyProgress').children].entries())
      link.setAttribute('aria-current', i === index ? 'step' : 'false')
    $('.reel .prev').setAttribute(
      'aria-label',
      index === 0 ? 'Return to introduction' : 'Previous chapter',
    )
    $('.reel .next').setAttribute(
      'aria-label',
      index === chapters.length - 1 ? 'Explore archive' : 'Next chapter',
    )
  }
  if (story) showCoverPhoto()
  else pickSky(skyChoices.querySelector('[aria-pressed=true]'))
  if (!reduced.matches && story)
    heading.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      400,
    )
}
function turnChapter(dir) {
  const index = chapter + dir
  location.hash =
    index < 0
      ? 'home'
      : index >= chapters.length
        ? 'archive'
        : 'story/' + chapters[index][0]
}
function swipe(node, onSlide) {
  let start
  node.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : null
    },
    { passive: true },
  )
  node.addEventListener('touchcancel', () => {
    start = null
  })
  node.addEventListener(
    'touchend',
    (e) => {
      const origin = start
      start = null
      if (!origin || e.touches.length) return
      const end = e.changedTouches[0]
      const dx = end.clientX - origin.clientX
      if (
        Math.abs(dx) > 50 &&
        Math.abs(dx) > Math.abs(end.clientY - origin.clientY)
      )
        onSlide(dx < 0 ? 1 : -1)
    },
    { passive: true },
  )
}
// Curated subject tags stay attached to the permanent frame numbers.
const subjects = [
  [
    'Sunsets',
    16,
    [12, 13, 14, 15, 16, 17, 30, 31, 32, 34, 40, 41, 42, 43, 44, 45],
    'evening dusk sundown',
  ],
  ['Trains', 23, [19, 20, 22, 23, 24, 25], 'railway rail carriages'],
  ['Palms', 9, [6, 7, 8, 9, 11, 17, 18, 20, 21, 27, 28, 30, 32], 'palm trees'],
  ['Storms', 2, [1, 2, 3, 4, 5, 28, 32, 33, 34], 'rain monsoon'],
  [
    'Fields',
    27,
    [6, 7, 11, 19, 20, 21, 22, 23, 24, 26, 27, 36],
    'farmland crops',
  ],
  ['Roads', 4, [1, 2, 3, 4, 5, 35, 36], 'road path tracks'],
  [
    'Hills',
    12,
    [6, 9, 10, 12, 16, 19, 20, 21, 22, 23, 24, 25, 26, 28, 29, 36, 38],
    'ridge hills',
  ],
  ['Blue hour', 44, [1, 3, 4, 40, 41, 42, 43, 44, 45], 'twilight night'],
]
const finder = $('#finder')
const query = $('#findQuery')
const results = $('#findResults')
const search = $('#search')
const indexText = new Map()
function matched(words, photo) {
  if (words.length === 1 && /^\d{1,2}$/.test(words[0]))
    return photo.id === Number(words[0])
  return words.every((word) => indexText.get(photo.id).includes(word))
}
function tokens(value) {
  return value.toLowerCase().trim().split(/\s+/)
}
function initSearch() {
  for (const p of photos) {
    const tags = subjects
      .filter(([, , ids]) => ids.includes(p.id))
      .map(([name, , , aliases]) => name + ' ' + aliases)
    indexText.set(
      p.id,
      [
        p.title,
        p.alt,
        p.story,
        p.location,
        p.captured,
        chapters.find((c) => c[0] === p.collection)?.[1],
        pad(p.id),
        ...tags,
      ]
        .join(' ')
        .toLowerCase(),
    )
  }
  for (const name of ['', ...subjects.map((s) => s[0])]) {
    const b = element('button', name || 'All')
    b.dataset.topic = name
    b.onclick = () => {
      search.value = name
      filters()
      b.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'instant',
      })
    }
    $('#subjects').append(b)
  }
  $('#findPhotos').disabled = false
}
function showResults() {
  const text = query.value.trim()
  const words = tokens(text)
  const matches = photos.filter((p) => matched(words, p))
  $('#findStatus').textContent = text
    ? matches.length + (matches.length === 1 ? ' photograph' : ' photographs')
    : 'Browse by subject'
  $('#clearFind').hidden = !text
  results.replaceChildren()
  results.classList.toggle('topics', !text)
  results.scrollTop = 0
  function tile(photo, name, action) {
    const button = element('button', '')
    const img = new Image()
    img.loading = 'lazy'
    img.src = image(photo, 600)
    img.alt = ''
    button.append(img, element('span', name))
    button.onclick = action
    results.append(button)
  }
  if (!text) {
    for (const [title, id] of subjects) {
      const photo = byId(id)
      if (photo)
        tile(photo, title, () => {
          query.value = title
          showResults()
          $('#clearFind').focus({ preventScroll: true })
        })
    }
    return
  }
  if (!matches.length) {
    results.append(
      element('p', 'No matches. Try “sunset”, “train” or “palms”.'),
    )
  }
  for (const photo of matches) {
    tile(photo, photo.title, () => {
      returnList = list
      list = matches
      open(photo)
    })
  }
}
function openFinder() {
  if (!photos.length || document.querySelector('dialog[open]')) return
  if (document.body.classList.contains('menuOpen')) {
    menu(false)
    $('#menu').focus({ preventScroll: true })
  }
  query.value = ''
  finder.showModal()
  showResults()
  query.focus()
}
finder.onclose = () => {
  if (location.hash === '#saved' && !viewer.open) filters()
}
$('#findPhotos').onclick = openFinder
$('#dismissFind').onclick = () => finder.close()
$('#clearFind').onclick = () => {
  query.value = ''
  showResults()
  query.focus()
}
query.oninput = showResults
query.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing && query.value.trim()) {
    e.preventDefault()
    results.querySelector('button')?.click()
  }
}
document.addEventListener('keydown', (e) => {
  if (
    e.key !== '/' ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.target.matches('input,textarea,select,[contenteditable]')
  )
    return
  e.preventDefault()
  openFinder()
})
function filters() {
  const [, slug] = location.hash.split('/')
  const group =
    location.hash.startsWith('#collection/') &&
    chapters.find((c) => c[0] === slug)
  const favorites = location.hash === '#saved'
  const words = tokens(search.value)
  $('#subjects').hidden = !!group || favorites
  for (const b of $('#subjects').children)
    b.setAttribute(
      'aria-pressed',
      b.dataset.topic.toLowerCase() === search.value.trim().toLowerCase(),
    )
  const year = $('#year').value,
    season = $('#season').value
  $('#heading').dataset.year = year
  $('#progress').textContent = ''
  $('#collection').value = group ? slug : ''
  $('#favorites').setAttribute('aria-pressed', favorites)
  $('#heading').textContent = favorites
    ? 'Saved photographs'
    : group
      ? group[1]
      : 'The archive'
  $('#returnStory').hidden = !group
  if (group) $('#returnStory').href = '#story/' + slug
  $('#description').textContent = group ? group[3] : ''
  list = photos.filter(
    (p) =>
      matched(words, p) &&
      (!season || season === p.season) &&
      (!favorites || saved.has(p.id)) &&
      (!group || p.collection === slug) &&
      (!year || (p.captured?.slice(0, 4) || 'undated') === year),
  )
  $('#count').textContent =
    pad(list.length) + (list.length === 1 ? ' photograph' : ' photographs')
  const onward = $('#nextCollection')
  onward.hidden = !group || !!words[0] || !!year || !!season
  if (!onward.hidden) {
    const [nextSlug, nextTitle, id] =
      chapters[(chapters.indexOf(group) + 1) % chapters.length]
    onward.href = '#collection/' + nextSlug
    onward.querySelector('strong').textContent = nextTitle
    onward.querySelector('img').src = image(byId(id))
  }
  const grid = $('#grid')
  grid.classList.toggle('empty', !list.length)
  grid.replaceChildren()
  if (!list.length) {
    grid.textContent = words[0]
      ? 'No photographs match this search. Try “palms”, “train” or “sunset”.'
      : favorites
        ? 'No saved photographs here yet. Open a photograph and choose Save.'
        : 'No photographs match these filters.'
    if (words[0] || season || year) {
      const reset = element('button', 'Clear filters')
      reset.onclick = () => {
        search.value = $('#year').value = $('#season').value = ''
        $('#subjects').scrollLeft = 0
        filters()
        search.focus()
      }
      grid.append(reset)
    }
  }
  for (const p of list) {
    const button = element('button', '', 'openPrint'),
      picture = document.createElement('picture'),
      avif = document.createElement('source')
    avif.type = 'image/avif'
    avif.srcset =
      image(p, 600, 'avif') + ' 600w, ' + image(p, 1440, 'avif') + ' 1440w'
    avif.sizes = '(max-width:680px) 90vw, (max-width:900px) 44vw, 29vw'
    const img = new Image(p.width, p.height)
    img.loading = 'lazy'
    img.alt = p.alt || p.title
    img.src = image(p, 600)
    picture.append(avif, img)
    button.setAttribute('aria-label', pad(p.id) + ' · ' + p.title)
    button.append(
      picture,
      element('small', pad(p.id)),
      element('span', p.title, 'printTitle'),
    )
    button.onclick = () => open(p)
    const tile = element('div', '', 'tile')
    const mark = element('button', '', 'bookmark')
    mark.setAttribute('aria-label', 'Save ' + p.title)
    mark.dataset.photoId = p.id
    mark.setAttribute('aria-pressed', saved.has(p.id))
    mark.append($('.saved svg').cloneNode(true))
    mark.onclick = () => {
      toggleSave(p)
      if (favorites) {
        const i = list.indexOf(p)
        filters()
        const remaining = grid.querySelectorAll('.bookmark')
        ;(
          remaining[Math.min(i, remaining.length - 1)] || $('#favorites')
        ).focus({ preventScroll: true })
      }
    }
    tile.style.setProperty('--ratio', p.width / p.height)
    tile.append(button, mark)
    grid.append(tile)
  }
  $('#book').hidden = !list.length || !year || year === 'undated'
  $('#download').disabled = !list.length || downloading
  for (const button of document.querySelectorAll(
    '.tools [data-mode],.tools .openTable',
  ))
    button.disabled = !list.length
}
function route() {
  menu(false)
  returnList = null
  if ($('#essay').open) $('#essay').close()
  if ($('#printView').open) $('#printView').close()
  if (viewer.open) {
    pause()
    museumSound.stop()
    scene?.clear()
    viewer.close()
  }
  if (tableView.open) tableView.close()
  if (journal.open) journal.close()
  if (finder.open) finder.close()
  const hash = location.hash
  document.title = 'Lens of Uday — Gaddamunugu, India'
  $('#search').value = $('#year').value = $('#season').value = ''
  $('#subjects').scrollLeft = 0
  if (hash.startsWith('#story/')) {
    if (
      !$('#grid').childElementCount ||
      list.length !== photos.length ||
      !$('#returnStory').hidden ||
      $('#subjects').hidden ||
      $('#subjects button')?.getAttribute('aria-pressed') !== 'true'
    )
      filters()
    const index = chapters.findIndex(([slug]) => hash === '#story/' + slug)
    if (index === -1) history.replaceState(null, '', '#home')
    cover(index)
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (index >= 0) document.title = chapters[index][1] + ' — Lens of Uday'

    return
  }
  if (!hash || hash === '#home') {
    if (chapter !== -1) cover(-1)
  }
  filters()
  if (hash === '#about' || hash === '#light') $(hash).scrollIntoView()
  if (hash.startsWith('#collection/')) {
    const idx = chapters.findIndex(([slug]) => hash === '#collection/' + slug)
    if (idx >= 0 && chapter !== idx) cover(idx)
  }
  if (hash === '#museum' || hash.startsWith('#museum/')) {
    open(byId(hash.split('/')[1]) || byId(2), 'museum', true)
  } else if (hash.startsWith('#photo/')) {
    const p = byId(hash.slice(7))
    if (p) open(p, 'photo', true)
    else $('#description').textContent = 'Photograph unavailable.'
  } else if (
    hash.startsWith('#collection/') ||
    hash === '#saved' ||
    hash === '#archive'
  )
    $('#archive').scrollIntoView()
}
function pause() {
  clearInterval(timer)
  timer = null
  viewer.classList.remove('playing')
  control('#play', 'play', museum ? 'Start tour' : 'Play')
}
function play() {
  if (timer) return pause()
  showControls()
  if (!museum) viewer.classList.add('playing')
  timer = setInterval(() => step(1), museum ? 7000 : 5500)
  control('#play', 'pause', 'Pause')
}
function pan() {
  const fit = Math.min(
    stage.clientWidth / current.width,
    stage.clientHeight / current.height,
  )
  const limit = (v, max) =>
    Math.sign(v) * Math.min(Math.abs(v), Math.max(0, max / 2))
  x = limit(x, current.width * zoom * fit - stage.clientWidth)
  y = limit(y, current.height * zoom * fit - stage.clientHeight)
  full.style.transform =
    'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')'
  control('#zoom', zoom === 1 ? 'zoom' : 'fit', zoom === 1 ? 'Zoom' : 'Fit')
}
// Keep the same thumbnail nodes while stepping so scrolling and focus survive.
const printStrip = $('#printStrip')
let stripList
function centerPrint() {
  const active = printStrip.querySelector('[aria-current=true]')
  if (!active || !printStrip.clientWidth) return
  printStrip.scrollLeft =
    active.offsetLeft + active.offsetWidth / 2 - printStrip.clientWidth / 2
}
new ResizeObserver(centerPrint).observe(printStrip)
function renderPrints() {
  if (stripList !== list) {
    stripList = list
    printStrip.replaceChildren()
    for (const [index, photo] of list.entries()) {
      const button = element('button', '')
      const img = new Image()
      img.alt = photo.title
      img.loading = 'lazy'
      img.src = image(photo, 600)
      button.append(img)
      button.title = photo.title
      button.onclick = () => {
        pause()
        if (photo === current) $('#zoom').click()
        else step(index - list.indexOf(current))
      }
      printStrip.append(button)
    }
  }
  const selected = list.indexOf(current)
  for (const [i, button] of [...printStrip.children].entries()) {
    button.tabIndex = i === selected ? 0 : -1
    button.setAttribute('aria-current', String(i === selected))
    if (i === selected)
      button.setAttribute('aria-label', 'Zoom in · ' + current.title)
    else button.removeAttribute('aria-label')
  }
  if (printStrip.contains(document.activeElement))
    printStrip.children[selected].focus({ preventScroll: true })
  requestAnimationFrame(centerPrint)
}
function photoOnly(active) {
  viewer.classList.toggle('photoOnly', active)
  const button = $('#focusPrint')
  button.setAttribute('aria-pressed', String(active))
  const label = active ? 'Show controls' : 'View photo only'
  button.setAttribute('aria-label', label)
  button.title = label + ' (F)'
  control('#focusPrint', active ? 'fit' : 'expand', label)
}
$('#focusPrint').onclick = () => {
  photoOnly(!viewer.classList.contains('photoOnly'))
  $('#focusPrint').focus({ preventScroll: true })
}
full.onclick = () => {
  if (viewer.classList.contains('photoOnly')) photoOnly(false)
}
function renderStrip() {
  const strip = $(museum ? '#roomStrip' : '#printStrip')
  $(museum ? '#printStrip' : '#roomStrip').hidden = true
  strip.hidden = lens || list.length < 2
  if (!museum) {
    if (!strip.hidden) renderPrints()
    return
  }
  const restoreFocus = strip.contains(document.activeElement)
  strip.replaceChildren()
  if (strip.hidden) return
  const index = list.indexOf(current)
  const count = Math.min(5, list.length)
  for (let i = 0; i < count; i++) {
    const offset = i - Math.floor(count / 2)
    const p = list[(index + offset + list.length) % list.length]
    const button = element('button', '')
    const img = new Image()
    img.alt = p.title
    img.src = image(p, 600)
    button.setAttribute('aria-current', String(!offset))
    if (!offset) button.setAttribute('aria-label', 'View photograph')
    button.append(img)
    button.onclick = () => {
      pause()
      if (offset) step(offset)
      else $('#mode').click()
    }
    strip.append(button)
  }
  if (restoreFocus)
    strip.querySelector('[aria-current=true]')?.focus({ preventScroll: true })
}
function display() {
  renderStrip()
  const p = current
  zoom = 1
  x = y = 0
  pan()
  $('#status').textContent = ''
  document.title = lens
    ? 'Living Lens — Lens of Uday'
    : p.title + ' — Lens of Uday'
  $('#position').textContent = lens
    ? 'Optical study'
    : pad(list.indexOf(p) + 1) + ' / ' + pad(list.length)
  $('#caption strong').textContent = lens ? 'Living Lens' : p.title
  $('#meta').textContent = lens
    ? 'Move across the lens to rotate it'
    : [p.location, p.captured, p.exif, p.story].filter(Boolean).join(' · ')
  const chapterInfo = chapters.find((c) => c[0] === p.collection)
  $('#printChapter').textContent = chapterInfo?.[1] || 'Lens of Uday'
  $('#printStory').textContent = chapterInfo?.[3] || ''
  if (chapterInfo) {
    const icon = $('.byline .chapterMark').cloneNode(false)
    icon.removeAttribute('class')
    const path = $(
      '.chapterMark [data-scene="' + p.collection + '"]',
    ).cloneNode()
    path.removeAttribute('hidden')
    icon.append(path)
    $('#printChapter').prepend(icon)
  }
  viewer.classList.toggle('singlePrint', list.length === 1)
  saveLabel(p)
  const earlier =
    p.viewpoint &&
    p.captured &&
    photos
      .filter((a) => a.viewpoint === p.viewpoint && a.captured < p.captured)
      .sort((a, b) => b.captured.localeCompare(a.captured))[0]
  $('#pair').hidden = true
  $('#compare').hidden = museum || lens || !earlier
  $('#compare').onclick = () => {
    if (!$('#pair').hidden) {
      display()
      return
    }
    pause()
    zoom = 1
    pan()
    $('#zoom').hidden = true
    $('#pair').hidden = false
    $('#compare').textContent = 'Exit comparison'
    $('#pair img').src = image(earlier)
    $('#pair img').alt = earlier.alt || earlier.title
    $('#meta').textContent = earlier.captured + ' / ' + p.captured
  }
  $('#postcard').hidden = lens || museum
  viewer.classList.toggle('visiting', museum)
  viewer.classList.toggle('optical', lens)
  $('#viewer .sound').hidden = !museum
  if (!museum) museumSound.stop()
  $('#room').hidden = !museum
  $('#wing').hidden = !museum
  if (!timer) control('#play', 'play', museum ? 'Start tour' : 'Play')
  if (museum) {
    $('#wing').value = galleryChapter
    $('#meta').textContent = [
      chapters.find((c) => c[0] === p.collection)?.[1],
      p.location,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  $('#compare').textContent = 'Then & now'
  control(
    '#mode',
    museum ? 'print' : 'museum',
    museum ? 'Photograph' : 'Museum',
  )
  $('#zoom').hidden = museum || lens
  $('#aperture').hidden = !lens
  for (const node of viewer.querySelectorAll(
    '#save,#share,#mode,#play,.circle',
  ))
    node.hidden = lens
  if (!lens) {
    if (
      !reduced.matches &&
      !museum &&
      !full.hidden &&
      full.getAttribute('src') !== image(p)
    )
      full.animate([{ opacity: 0.52 }, { opacity: 1 }], 300)
    history.replaceState(null, '', (museum ? '#museum/' : '#photo/') + p.id)
    full.src = image(p)
    full.alt = p.alt || p.title
  }
  canvas.hidden = !(museum || lens)
  full.hidden = !canvas.hidden
  if (!canvas.hidden) render3D(++generation)
  else {
    generation++
    scene?.clear()
    $('#approach').textContent = 'Closer'
    $('#museumLoading').hidden = true
  }
}
async function render3D(token) {
  const pending = setTimeout(() => {
    if (token === generation) $('#museumLoading').hidden = false
  }, 450)
  try {
    const { create } = await import('./museum.js?v=edition16')
    if (token !== generation) return
    scene ??= create(canvas)
    await scene.show(current, lens, list)
  } catch (error) {
    if (token !== generation) return
    museum = lens = false
    pause()
    display()
    $('#status').textContent = '3D unavailable. Showing the photograph instead.'
  } finally {
    clearTimeout(pending)
    if (token === generation) $('#museumLoading').hidden = true
  }
}
let galleryChapter = '',
  returnList
function open(p, mode = 'photo', direct = false) {
  if (!p) return
  origin = direct ? (mode === 'museum' ? '#home' : '#archive') : location.hash
  if (!list.includes(p) || mode === 'lens') list = photos
  galleryChapter =
    chapters.find(
      ([slug]) => list.length && list.every((item) => item.collection === slug),
    )?.[0] || ''
  $('#approach').textContent = 'Closer'
  current = p
  museum = mode === 'museum'
  lens = mode === 'lens'
  photoOnly(false)
  viewer.showModal()
  $('#close').focus()
  display()
  if (mode === 'cinema') play()
}
function step(d) {
  current = list[(list.indexOf(current) + d + list.length) % list.length]
  display()
}
function close() {
  if (!lens)
    history.replaceState(
      null,
      '',
      origin || location.pathname + location.search,
    )
  viewer.close()
  if (returnList) {
    list = returnList
    returnList = null
  }
  if (finder.open) return
  if (origin === '#saved') filters()
  else if (
    list === photos &&
    (origin.startsWith('#collection/') ||
      $('#year').value ||
      $('#season').value ||
      $('#search').value)
  )
    filters()
}
viewer.oncancel = (e) => {
  e.preventDefault()
  if (viewer.classList.contains('photoOnly')) return photoOnly(false)
  close()
}
viewer.onclose = () => {
  if (viewer.open) return
  museumSound.stop()
  $('#museumLoading').hidden = true
  document.title =
    location.hash.startsWith('#story/') && chapter >= 0
      ? chapters[chapter][1] + ' — Lens of Uday'
      : 'Lens of Uday — Gaddamunugu, India'
  pause()
  generation++
  scene?.clear()
}
$('#close').onclick = close
$('#play').onclick = play
document.addEventListener('visibilitychange', () => {
  if (document.hidden && viewer.open) {
    pause()
    museumSound.stop()
  }
})
$('#zoom').onclick = () => {
  pause()
  zoom = zoom === 1 ? 2.5 : 1
  if (zoom > 1)
    full.src = current.src.split('/').map(encodeURIComponent).join('/')
  pan()
}
full.ondblclick = $('#zoom').onclick
full.onpointerdown = (e) => {
  if (zoom === 1) return
  dragging = [e.clientX - x, e.clientY - y]
  full.setPointerCapture(e.pointerId)
}
full.onpointermove = (e) => {
  if (!dragging) return
  x = e.clientX - dragging[0]
  y = e.clientY - dragging[1]
  pan()
}
full.onlostpointercapture = () => (dragging = null)
function saveLabel(p) {
  $('#save').setAttribute('aria-pressed', saved.has(p.id))
  control('#save', 'bookmark', saved.has(p.id) ? 'Saved' : 'Save')
}
function savedCount() {
  $('#savedCount').hidden = !saved.size
  $('#savedCount').textContent = saved.size
  $('.saved').setAttribute('aria-label', saved.size + ' saved photographs')
}
function toggleSave(p) {
  saved.has(p.id) ? saved.delete(p.id) : saved.add(p.id)
  savedCount()
  document
    .querySelector('.bookmark[data-photo-id="' + p.id + '"]')
    ?.setAttribute('aria-pressed', saved.has(p.id))
  try {
    localStorage.setItem('lou:saved', JSON.stringify([...saved]))
  } catch {
    $(viewer.open ? '#status' : '#progress').textContent =
      'Saved for this session only'
  }
}
savedCount()
$('#save').onclick = () => {
  toggleSave(current)
  saveLabel(current)
}
$('#share').onclick = async () => {
  pause()
  try {
    if (navigator.share)
      await navigator.share({ title: current.title, url: location.href })
    else {
      await navigator.clipboard.writeText(location.href)
      $('#status').textContent = 'Link copied'
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('#status').textContent = location.href
  }
}
$('#mode').onclick = () => {
  pause()
  museum = !museum
  display()
}
$('#wing').onchange = () => {
  pause()
  returnList ??= list
  galleryChapter = $('#wing').value
  list = galleryChapter
    ? photos.filter((p) => p.collection === galleryChapter)
    : photos
  current = list[0]
  display()
}
$('#approach').onclick = () => {
  $('#approach').textContent = scene?.adjust('close') ? 'Step back' : 'Closer'
}
let press
canvas.onpointerdown = (e) => {
  press = [e.clientX, e.clientY]
}
canvas.onclick = (e) => {
  if (
    !museum ||
    !press ||
    Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 10
  )
    return
  const slot = scene?.pick(e)
  if (slot === 0) $('#mode').click()
  else if (slot) {
    pause()
    step(slot)
  }
}
for (const key of ['wall', 'frame', 'place', 'aperture'])
  $('#' + key).onclick = () => scene?.adjust(key)
for (const dir of [-1, 1]) {
  const cls = dir === 1 ? '.next' : '.prev'
  $('#home ' + cls).onclick = () => turnChapter(dir)
  $('#stage ' + cls).onclick = () => step(dir)
  $('.printNav' + cls).onclick = () => step(dir)
}
document.addEventListener('keydown', (event) => {
  if (
    scrollY > innerHeight * 0.45 ||
    document.querySelector('dialog[open]') ||
    event.target.matches('input,textarea,select')
  )
    return
  if (
    chapter < 0 ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    !['ArrowLeft', 'ArrowRight'].includes(event.key) ||
    document.body.classList.contains('menuOpen')
  )
    return
  event.preventDefault()
  turnChapter(event.key === 'ArrowRight' ? 1 : -1)
})
portrait.onchange = () => {
  if (!photos.length) return
  if (chapter < 0) pickSky(skyChoices.querySelector('[aria-pressed=true]'))
  else if (!previewId) showCoverPhoto()
}
swipe($('#home'), (dir) => {
  if (
    !document.body.classList.contains('menuOpen') &&
    (chapter >= 0 || dir > 0)
  )
    turnChapter(dir)
})
swipe(stage, (d) => {
  if (zoom === 1 && !lens && $('#pair').hidden) step(d)
})
viewer.onkeydown = (e) => {
  if (e.target.type === 'range' || e.target.tagName === 'SELECT') return
  if (
    !museum &&
    !lens &&
    !timer &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    e.key.toLowerCase() === 'f'
  ) {
    e.preventDefault()
    if (!e.repeat) $('#focusPrint').click()
  }
  if (!lens && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    step(e.key === 'ArrowLeft' ? -1 : 1)
  }
}
function menu(show) {
  $('#links').hidden = !show
  $('#links').classList.toggle('open', show)
  $('#menu').setAttribute('aria-expanded', show)
  $('#menu').setAttribute('aria-label', show ? 'Close menu' : 'Open menu')
  document.body.classList.toggle('menuOpen', show)
  for (const section of document.querySelectorAll(
    'main>section:not(#home),footer,.intro,.base,.primary,.closing',
  ))
    section.inert = show
  if (show) {
    $('#links').scrollTop = 0
    $('#findPhotos').focus({ preventScroll: true })
  }
}
$('#menu').onclick = () => menu(!$('#links').classList.contains('open'))
$('header').addEventListener('click', (e) => {
  if (e.target.closest('#menu')) return
  const target = e.target.closest('a')?.hash
  if (target && target === location.hash && target.startsWith('#story/'))
    route()
  if (e.target.closest('a,button')) {
    menu(false)
    if (e.target.closest('#links') && !document.querySelector('dialog[open]'))
      $('#menu').focus({ preventScroll: true })
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && document.body.classList.contains('menuOpen')) {
    const first = $('.brand'),
      last = $('#menu')
    if (
      (e.shiftKey && e.target === first) ||
      (!e.shiftKey && e.target === last)
    ) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
  }
  if (e.key === 'Escape' && document.body.classList.contains('menuOpen')) {
    menu(false)
    $('#menu').focus()
  }
})
matchMedia('(max-width: 960px)').addEventListener('change', () => menu(false))
function layout(compact) {
  $('#grid').classList.toggle('mosaic', compact)
  $('#tiles').setAttribute('aria-pressed', compact)
  $('#prints').setAttribute('aria-pressed', !compact)
}
$('#toolsToggle').onclick = () => {
  const toggle = $('#toolsToggle')
  const expanded = toggle.getAttribute('aria-expanded') !== 'true'
  toggle.setAttribute('aria-expanded', String(expanded))
  toggle.querySelector('span').textContent = expanded ? '−' : '+'
}
$('#tiles').onclick = () => layout(true)
$('#prints').onclick = () => layout(false)
$('#backToFilters').onclick = () => {
  $('#archive').scrollIntoView()
  search.focus({ preventScroll: true })
}
$('#search').oninput = filters
$('#search').onkeydown = (e) => {
  if (e.key === 'Enter' && list.length) $('#grid .openPrint').focus()
}
// Reveal navigation when the reader reverses direction in the long archive.
const masthead = $('header')
let lastY = scrollY
addEventListener(
  'scroll',
  () => {
    if (
      document.body.classList.contains('menuOpen') ||
      document.querySelector('dialog[open]')
    )
      return
    const bounds = $('#grid').getBoundingClientRect()
    $('#backToFilters').hidden =
      bounds.top > -100 || bounds.bottom < innerHeight * 0.55
    if (scrollY < innerHeight * 0.7) masthead.classList.remove('returning')
    else if (Math.abs(scrollY - lastY) > 8)
      masthead.classList.toggle('returning', scrollY < lastY)
    if (Math.abs(scrollY - lastY) > 8) lastY = scrollY
  },
  { passive: true },
)
masthead.addEventListener('click', (e) => {
  if (e.target.closest('a')) masthead.classList.remove('returning')
})
$('#year').onchange = $('#season').onchange = filters
$('#collection').onchange = (e) =>
  (location.hash = e.target.value ? 'collection/' + e.target.value : 'archive')
$('#favorites').onclick = () =>
  (location.hash = location.hash === '#saved' ? 'archive' : 'saved')
$('#pair input').oninput = (e) =>
  ($('#pair img').style.clipPath =
    'inset(0 ' + (100 - e.target.value) + '% 0 0)')
let downloading = false
$('#download').onclick = async () => {
  downloading = true
  $('#download').disabled = true
  const selection = [...list],
    message = $('#progress')
  try {
    if (!navigator.serviceWorker || !window.caches) throw Error('Unavailable')
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.active) throw Error('Offline support still starting')
    const cache = await caches.open('lens-of-uday-v1')
    for (const [n, p] of selection.entries()) {
      message.textContent =
        'Saving ' + (n + 1) + ' of ' + selection.length + ' photographs…'
      const urls = [
        image(p),
        image(p, 600),
        image(p, 600, 'avif'),
        image(p, 1440, 'avif'),
        p.src.split('/').map(encodeURIComponent).join('/'),
      ]
      await Promise.all(
        urls.map(async (url) => {
          if (!(await cache.match(url))) await cache.add(url)
        }),
      )
    }
    message.textContent =
      selection.length + ' photographs available offline on this device.'
  } catch {
    message.textContent =
      'Download incomplete. Check the connection, browser storage and HTTPS, then retry.'
  } finally {
    downloading = false
    $('#download').disabled = !list.length
  }
}
$('#book').onclick = async () => {
  const imgs = [...document.querySelectorAll('#grid img')]
  try {
    await Promise.all(
      imgs.map((img) => {
        img.loading = 'eager'
        return img.decode()
      }),
    )
    window.print()
  } catch {
    $('#progress').textContent = 'Some photographs could not load for printing.'
  }
}
let idle
function showControls() {
  viewer.classList.remove('quiet')
  clearTimeout(idle)
  idle = setTimeout(() => viewer.classList.add('quiet'), 2400)
}
viewer.addEventListener('pointermove', showControls)
viewer.addEventListener('pointerdown', showControls)
viewer.addEventListener('keydown', showControls)
function initGalleryEntrance() {
  const wall = $('#galleryWall')
  const windowEl = $('#galleryWindow')
  const prints = [13, 14, 15].map(byId)
  let chosen = 1
  function visit(photo) {
    returnList = list
    list = photos
    open(photo, 'museum')
  }
  function position(index) {
    chosen = (index + prints.length) % prints.length
    const offset =
      (chosen - 1) *
      Math.min(
        wall.clientWidth * 0.35,
        (wall.clientWidth - windowEl.clientWidth) / 2,
      )
    wall.style.setProperty('--offset', -offset + 'px')
    $('#wallTitle').textContent = prints[chosen].title
    for (const [i, button] of wall.querySelectorAll('button').entries())
      button.inert = wall.clientWidth > windowEl.clientWidth && i !== chosen
  }
  for (const photo of prints) {
    const button = element('button', '')
    button.setAttribute('aria-label', 'Enter museum at ' + photo.title)
    button.append(element('span', photo.title, 'outbound'))
    button.onclick = () => visit(photo)
    wall.append(button)
  }
  new ResizeObserver(() => position(chosen)).observe(windowEl)
  $('.galleryFoot .prev').onclick = () => position(chosen - 1)
  $('.galleryFoot .next').onclick = () => position(chosen + 1)
  swipe(windowEl, (dir) => {
    if (wall.clientWidth > windowEl.clientWidth) position(chosen + dir)
  })
  $('#enterGallery').disabled = false
  $('#enterGallery').onclick = () => visit(prints[chosen])
}
function initLightStudies() {
  const studies = [
    [
      'The bend',
      2,
      5,
      'Follow the road to the lone tree. Above it, a seam of sunlight breaks through the clouds.',
    ],
    [
      'The fields',
      6,
      27,
      'Look for the palms on the horizon. Follow the furrows back toward the sky.',
    ],
    [
      'Afterglow',
      40,
      44,
      'Look just above the rooftops, where a band of peach gives way to blue.',
    ],
  ]
  const stage = $('#lightStage')
  const slider = $('#splitLight')
  const tabs = $('#lightPairs')
  const sides = [
    [$('#lightLeft'), $('#openLeft')],
    [$('#lightRight'), $('#openRight')],
  ]
  function split() {
    stage.style.setProperty('--percent', slider.value)
    slider.setAttribute(
      'aria-valuetext',
      slider.value + '% left, ' + (100 - slider.value) + '% right',
    )
  }
  slider.oninput = split
  function select(index) {
    const [, left, right, text] = studies[index]
    const pair = [byId(left), byId(right)]
    for (const [i, button] of [...tabs.children].entries())
      button.setAttribute('aria-pressed', String(i === index))
    $('#lightText').textContent = text
    slider.value = 50
    split()
    sides.forEach(([img, button], i) => {
      const photo = pair[i]
      img.alt = photo.alt || photo.title
      img.onerror = () => {
        img.onerror = null
        img.src = image(photo, 600)
      }
      img.src = image(photo)
      button.textContent = 'Frame ' + pad(photo.id)
      button.setAttribute(
        'aria-label',
        button.textContent + ' · ' + photo.title,
      )
      button.onclick = () => {
        returnList = list
        list = pair
        open(photo)
      }
    })
  }
  for (const [index, [name]] of studies.entries()) {
    const button = element('button', name)
    button.onclick = () => select(index)
    tabs.append(button)
  }
  select(0)
}
async function start() {
  photos = (await (await fetch('photos.json')).json()).photos
  initSearch()
  initLightStudies()
  skyChoices.hidden = false
  for (const [index, [slug, title]] of chapters.entries()) {
    $('#collection').add(new Option(title, slug))
    if (photos.some((p) => p.collection === slug))
      $('#wing').add(new Option(title, slug))
    const link = element('a', pad(index + 1))
    link.href = '#story/' + slug
    link.setAttribute('aria-label', pad(index + 1) + ' ' + title)
    link.title = title
    $('.storyProgress').append(link)
    const count = photos.filter((photo) => photo.collection === slug).length
    const quantity = pad(count) + (count === 1 ? ' photograph' : ' photographs')
    $('#covers').append(collectionCard(index, quantity))
  }
  showStudy(0)
  $('#land img').alt = currentCover().alt || currentCover().title
  $('#expandCover').disabled = false
  $('#expandCover').onclick = () => {
    returnList = list
    list =
      chapter < 0
        ? photos
        : photos.filter((p) => p.collection === chapters[chapter][0])
    open(currentCover())
  }
  initEssay()
  initTable()
  for (const year of [
    ...new Set(photos.map((p) => p.captured?.slice(0, 4)).filter(Boolean)),
  ]
    .sort()
    .reverse())
    $('#year').add(new Option(year, year))
  for (const season of new Set(photos.map((p) => p.season).filter(Boolean))) {
    $('#season').hidden = false
    $('#season').add(new Option(season, season))
  }
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          entry.target.animate(
            [
              { opacity: 0.45, transform: 'translateY(18px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 700, easing: 'ease-out' },
          )
          observer.unobserve(entry.target)
        }
    })
    for (const node of document.querySelectorAll('#covers article,#about>div'))
      observer.observe(node)
  }
  $('#year').hidden = !photos.some((p) => p.captured)
  const daily = photos[Math.floor(Date.now() / 86400000) % photos.length]
  $('#dailyTitle').textContent = daily.title
  $('#daily img').src = image(daily, 1440)
  $('#daily img').alt = daily.alt === daily.title ? '' : daily.alt || ''
  $('#daily img').loading = 'lazy'
  $('#daily').onclick = () => open(daily)
  $('#lens').onclick = () => open(photos[0], 'lens')
  initGalleryEntrance()
  for (const b of document.querySelectorAll('[data-mode]'))
    b.onclick = () => {
      if (b.closest('#home')) {
        returnList = list
        list = photos
        open(currentCover(), 'museum')
      } else open(list[0], b.dataset.mode)
    }
  window.onhashchange = route
  if (!location.hash && 'IntersectionObserver' in window) {
    // Keep the opening lightweight. Explicit routes always build their own list.
    list = photos
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        if (!$('#grid').childElementCount && !location.hash) filters()
      },
      { rootMargin: '125% 0px' },
    )
    observer.observe($('#archive'))
  } else route()
}
start().catch((e) => {
  console.error(e)
  $('#grid').textContent = 'Archive unavailable. Please reconnect and reload.'
})
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(console.warn)

// Three hand-picked prints per collection. Only the first loads until the reader browses.
const studies = [
  [2, 4, 32],
  [6, 9, 17],
  [23, 25, 35],
  [12, 31, 16],
  [44, 43, 40],
]
function showStudy(index, focus = false) {
  const cards = $('#covers').children
  for (const [i, card] of [...cards].entries()) {
    const selected = i === index
    card.classList.toggle('selected', selected)
    if (selected)
      card.querySelector('.plate').sizes = '(max-width:880px) 92vw, 53vw'
    card.querySelector('.spine').hidden = selected
    card.querySelector('.studyDetail').hidden = !selected
  }
  if (!focus) return
  const card = cards[index]
  card.querySelector('.studyCaption').focus({ preventScroll: true })
  const rect = card.getBoundingClientRect()
  if (rect.top < 78 || rect.bottom > innerHeight)
    card.scrollIntoView({
      block: 'center',
      behavior: reduced.matches ? 'instant' : 'smooth',
    })
}

function collectionCard(index, quantity) {
  const [slug, title, , story] = chapters[index]
  const card = element('article', '')
  const prints = studies[index].map(byId).filter(Boolean)
  const number = pad(index + 1)
  const spine = element('button', '', 'spine')
  spine.append(
    element('span', number, 'ordinal'),
    element('span', title, 'spineTitle'),
  )

  spine.onclick = () => {
    cover(index)
    if (location.hash.startsWith('#story/')) {
      history.replaceState(null, '', '#story/' + slug)
      document.title = title + ' — Lens of Uday'
    }
    showStudy(index, true)
  }
  const imageEl = new Image()
  imageEl.loading = 'lazy'
  imageEl.fetchPriority = 'low'
  imageEl.alt = ''
  imageEl.className = 'plate'
  imageEl.sizes = '(max-width:880px) 36vw, 12vw'
  const detail = element('div', '', 'studyDetail')
  const expand = element('button', '', 'expandStudy')
  expand.append($('#expandCover svg').cloneNode(true))
  const pages = element('div', '', 'pages')
  const caption = element('a', '', 'studyCaption')
  caption.href = '#collection/' + slug
  caption.append(
    element('span', title, 'studyTitle'),
    element('span', story, 'studyStory'),
    element('span', 'View chapter', 'outbound'),
  )
  const kicker = element(
    'span',
    'Chapter ' + number + '  ·  ' + quantity,
    'studyNumber',
  )
  detail.append(kicker, caption, expand, pages)
  let active = 0
  function select(n) {
    active = (n + prints.length) % prints.length
    const photo = prints[active]
    imageEl.srcset =
      image(photo, 600) + ' 600w, ' + image(photo, 1440) + ' 1440w'
    imageEl.src = image(photo, 1440)
    expand.setAttribute('aria-label', 'View photograph · ' + photo.title)
    for (const [i, item] of [...pages.children].entries())
      item.setAttribute('aria-pressed', i === active)
    if (!reduced.matches && card.isConnected)
      imageEl.animate([{ opacity: 0.55 }, { opacity: 1 }], 320)
  }
  prints.forEach((photo, i) => {
    const page = element('button', '')
    const thumbnail = new Image()
    thumbnail.alt = ''
    thumbnail.loading = 'lazy'
    thumbnail.src = image(photo, 600)
    page.append(thumbnail)
    page.setAttribute('aria-label', 'Preview ' + photo.title)
    page.onclick = () => select(i)
    pages.append(page)
  })
  expand.onclick = () => {
    returnList = list
    list = photos.filter((photo) => photo.collection === slug)
    open(prints[active])
  }
  swipe(detail, (dir) => select(active + dir))
  card.onkeydown = (event) => {
    if (
      event.target !== spine &&
      ['ArrowLeft', 'ArrowRight'].includes(event.key)
    )
      return
    const direction = {
      ArrowLeft: -1,
      ArrowUp: -1,
      ArrowRight: 1,
      ArrowDown: 1,
    }[event.key]
    if (!direction) return
    event.preventDefault()
    const next =
      $('#covers').children[
        (index + direction + chapters.length) % chapters.length
      ]
    next
      .querySelector('.spine:not([hidden]), .studyDetail:not([hidden]) a')
      .focus()
  }
  detail.onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    select(active + (event.key === 'ArrowRight' ? 1 : -1))
    if (pages.contains(event.target))
      pages.children[active].focus({ preventScroll: true })
  }
  card.append(imageEl, spine, detail)
  select(0)
  return card
}

function initEssay() {
  // Each pair follows a single motif from the wider landscape into a detail.
  const scenes = [
    [2, 4, 'The road bends out of sight.'],
    [34, 1, 'Above it, the sky opens.'],
    [6, 8, 'Light travels across the fields.'],
    [17, 9, 'The palms catch it first.'],
    [23, 22, 'A thread of red crosses the green.'],
    [22, 25, 'For a moment, between two trees…'],
    [16, 13, 'The hills hold the last of the sun.'],
    [14, 31, 'A tree becomes a silhouette.'],
    [44, 43, 'The colour goes slowly.'],
    [40, 45, 'What stays is the shape of home.'],
  ]
  const dialog = $('#essay'),
    screen = $('#screen'),
    duration = 6,
    total = scenes.length * duration
  let elapsed = 0,
    previous = 0,
    playing = false,
    frame = -1,
    loop,
    request = 0
  const filmSound = soundtrack(
    $('#essay .sound'),
    false,
    () => elapsed,
    () => playing,
  )
  const clock = (n) => pad(Math.floor(n / 60)) + ':' + pad(Math.floor(n % 60))
  const source = (i) => byId(scenes[i][innerWidth < innerHeight ? 1 : 0])
  const cues = scenes.map(([, , text], i) => {
    const button = element('button', '')
    button.setAttribute('aria-label', 'Scene ' + (i + 1) + '. ' + text)
    button.onclick = () => seek(i)
    $('#timeline').append(button)
    return button
  })
  function show(i) {
    const token = ++request
    frame = i
    const p = source(i)
    const img = new Image()
    img.alt = p.alt || p.title
    img.src = image(p)
    img
      .decode()
      .catch(() => {
        img.src = p.src
      })
      .then(() => {
        if (token !== request || !dialog.open) return
        const old = screen.lastElementChild
        screen.append(img)
        if (!reduced.matches && old)
          img.animate([{ opacity: 0 }, { opacity: 1 }], 900).onfinish = () =>
            old.remove()
        else old?.remove()
        const chapterIndex = Math.floor(i / 2)
        $('#filmChapter').textContent =
          pad(chapterIndex + 1) + '  /  ' + chapters[chapterIndex][1]
        $('#line').textContent = scenes[i][2]
        $('#seeFrame').href = '#photo/' + p.id
        $('#seeFrame').textContent = 'View photograph ' + pad(p.id)
        if (!reduced.matches)
          $('#line').animate(
            [
              { opacity: 0, transform: 'translateY(8px)' },
              { opacity: 1, transform: 'none' },
            ],
            650,
          )
        if (i + 1 < scenes.length) new Image().src = image(source(i + 1))
      })
  }
  function paint() {
    const i = Math.min(scenes.length - 1, Math.floor(elapsed / duration))
    if (i !== frame) show(i)
    if ($('#time').textContent !== clock(elapsed) + ' / ' + clock(total))
      $('#time').textContent = clock(elapsed) + ' / ' + clock(total)
    cues.forEach((cue, n) =>
      cue.style.setProperty(
        '--progress',
        Math.min(1, Math.max(0, elapsed / duration - n)),
      ),
    )
  }
  function tick() {
    const now = performance.now()
    elapsed = Math.min(total, elapsed + (now - previous) / 1000)
    previous = now
    paint()
    if (elapsed === total) setPlaying(false)
  }
  function setPlaying(value) {
    clearInterval(loop)
    playing = value
    $('#essay .sound').disabled = !value
    dialog.classList.toggle('paused', !value)
    if (value) {
      if (elapsed >= total) elapsed = 0
      previous = performance.now()
      loop = setInterval(tick, 50)
    }
    filmSound.sync(value)
    $('#toggleFilm').textContent = value
      ? 'Pause'
      : elapsed === total
        ? 'Replay'
        : 'Play'
    paint()
  }
  function seek(i) {
    elapsed = Math.max(0, Math.min(scenes.length - 1, i)) * duration
    setPlaying(playing)
  }
  $('#watch').disabled = false
  $('#watch').onclick = () => {
    elapsed = 0
    frame = -1
    dialog.showModal()
    $('#toggleFilm').focus()
    setPlaying(true)
  }
  $('#toggleFilm').onclick = () => setPlaying(!playing)
  $('#exitFilm').onclick = () => dialog.close()
  $('#essay .prev').onclick = () => seek(frame - 1)
  $('#essay .next').onclick = () => seek(frame + 1)
  swipe(screen, (d) => seek(frame + d))
  dialog.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      seek(frame + (e.key === 'ArrowLeft' ? -1 : 1))
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      setPlaying(!playing)
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dialog.open) setPlaying(false)
  })
  dialog.onclose = () => {
    filmSound.stop()
    clearInterval(loop)
    request++
    screen.replaceChildren()
  }
}

// Instagram posts remain separate from the permanent, numbered archive.
// The HTML previews survive a blocked feed or a mismatched cached script.
const previews = new Map(
  [...document.querySelectorAll('#albums [data-photo]')].map((img) => [
    img.dataset.photo,
    img.src,
  ]),
)
// Titles for the original six sets stay attached to their Instagram post IDs.
const journalTitles = new Map([
  ['17884322610553189', 'Annavaram'],
  ['18058389161643893', 'Chasing quiet skies'],
  ['18106165859591900', 'Seven days, one moon'],
  ['17904809001478220', 'The first light'],
  ['18113822780073928', 'After sunset'],
  ['17918060382440597', 'Where the hills meet the sky'],
])
const journal = $('#journal')
const frames = $('#frames')
const journalImage = $('#journalImage')
let activeAlbum, frameIndex

function photoSource(item) {
  return item.preview || item.url
}
let zoomed = false
let dragStart
let offsetX = 0,
  offsetY = 0
function journalPan() {
  if (!journalImage.naturalWidth) return
  const {
    clientWidth: w,
    clientHeight: h,
    naturalWidth: iw,
    naturalHeight: ih,
  } = journalImage
  const fit = Math.min(w / iw, h / ih) * 2.5
  const clamp = (value, size) =>
    Math.sign(value) * Math.min(Math.abs(value), Math.max(0, size / 2))
  offsetX = clamp(offsetX, iw * fit - w)
  offsetY = clamp(offsetY, ih * fit - h)
  journalImage.style.transform =
    'translate(' + offsetX + 'px,' + offsetY + 'px) scale(2.5)'
}
function journalZoom(on) {
  zoomed = on
  offsetX = offsetY = 0
  dragStart = null
  $('#journalZoom').textContent = on ? 'Fit' : 'Zoom'
  $('#journalZoom').setAttribute('aria-pressed', on)
  journalImage.classList.toggle('magnified', on)
  if (on) journalPan()
  else journalImage.style.transform = ''
}
$('#journalZoom').onclick = journalImage.ondblclick = () => journalZoom(!zoomed)
journalImage.onpointerdown = (e) => {
  if (!zoomed || !e.isPrimary) return
  dragStart = [e.clientX - offsetX, e.clientY - offsetY]
  journalImage.setPointerCapture(e.pointerId)
}
journalImage.onpointermove = (e) => {
  if (!dragStart || !e.isPrimary) return
  offsetX = e.clientX - dragStart[0]
  offsetY = e.clientY - dragStart[1]
  journalPan()
}
journalImage.onlostpointercapture = () => (dragStart = null)
new ResizeObserver(() => {
  if (zoomed) journalPan()
}).observe(journalImage)
function showFrame(n) {
  journalZoom(false)
  $('#journalZoom').disabled = true
  journalImage.onload = () => {
    $('#journalZoom').disabled = false
  }
  const { items, title } = activeAlbum
  frameIndex = (n + items.length) % items.length
  const item = items[frameIndex]
  const thumb = frames.children[frameIndex]
  for (const button of frames.children)
    button.setAttribute('aria-pressed', String(button === thumb))
  frames.scrollLeft =
    thumb.offsetLeft - (frames.clientWidth - thumb.clientWidth) / 2
  $('#journalPosition').textContent =
    pad(frameIndex + 1) + ' / ' + pad(items.length)
  $('#journalError').hidden = true
  journalImage.hidden = false
  journalImage.alt = title + ' · photograph ' + (frameIndex + 1)
  const fallback = photoSource(item)
  journalImage.onerror = () => {
    if (journalImage.src !== fallback) {
      journalImage.src = fallback
      return
    }
    journalImage.hidden = true
    $('#journalError').hidden = false
  }
  journalImage.src = item.large || fallback
  if (!reduced.matches)
    journalImage.animate([{ opacity: 0.45 }, { opacity: 1 }], 300)
}
function toggleNote(show) {
  $('#readNote').setAttribute('aria-expanded', String(show))
  $('#journalNote').hidden = !show
}
function openAlbum(data, startIndex = 0) {
  activeAlbum = data
  $('#journalTitle').textContent = data.title
  $('#journalDate').textContent = data.date
  $('#journalSource').href = $('#journalError').href = data.permalink
  $('#journalNote').textContent = data.caption
  $('#readNote').hidden = !data.caption
  toggleNote(false)
  frames.replaceChildren()
  for (const [i, item] of data.items.entries()) {
    const button = element('button', '')
    button.setAttribute('aria-label', 'Photograph ' + (i + 1))
    const img = new Image()
    img.alt = ''
    img.referrerPolicy = 'no-referrer'
    img.onerror = () => {
      button.textContent = pad(i + 1)
    }
    img.src = item.preview || item.small || item.url
    button.append(img)
    button.onclick = () => showFrame(i)
    frames.append(button)
  }
  for (const el of journal.querySelectorAll('.circle,#frames'))
    el.hidden = data.items.length < 2
  journal.showModal()
  showFrame(startIndex)
}
$('#readNote').onclick = () => toggleNote($('#journalNote').hidden)
$('#journalClose').onclick = () => journal.close()
$('#journal .next').onclick = () => showFrame(frameIndex + 1)
$('#journal .prev').onclick = () => showFrame(frameIndex - 1)
journal.onkeydown = (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    showFrame(frameIndex + (e.key === 'ArrowLeft' ? -1 : 1))
    if (frames.contains(document.activeElement))
      frames.children[frameIndex].focus({ preventScroll: true })
  }
}
swipe($('#journalStage'), (d) => {
  if (!zoomed) showFrame(frameIndex + d)
})
function albumData(post) {
  if (
    post.visibility === 'hidden' ||
    !/^https:\/\/www\.instagram\.com\/(p|reel)\//.test(post.permalink)
  )
    return
  const items = (post.children?.length ? post.children : [post])
    .filter((item) => item.mediaType === 'IMAGE')
    .map((item) => ({
      url: item.sizes?.medium?.mediaUrl || item.mediaUrl,
      large: item.sizes?.large?.mediaUrl,
      small: item.sizes?.small?.mediaUrl,
      preview: previews.get(String(item.id)),
    }))
    .filter((item) => item.preview || /^https:\/\//.test(item.url))
  if (!items.length) return
  const date = new Date(post.timestamp)
  const caption = String(post.caption || '').trim()
  const firstLine = caption
    .split(/[\n.!?]/)[0]
    .replace(/^#+/, '')
    .trim()
  const title =
    journalTitles.get(String(post.id)) ||
    (firstLine.length > 45 ? firstLine.slice(0, 42) + '…' : firstLine) ||
    'Field notes'
  return {
    items,
    title,
    caption,
    permalink: post.permalink,
    date: Number.isNaN(date.getTime())
      ? 'Instagram'
      : date.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
  }
}

function album(data, index) {
  const { items, title } = data
  const figure = element('figure', '')
  figure.dataset.number = index + 1
  const button = element('button', '', 'albumCover')
  button.setAttribute(
    'aria-label',
    'Open ' +
      title +
      ', ' +
      items.length +
      (items.length === 1 ? ' photo' : ' photos'),
  )
  const img = new Image()
  img.loading = 'lazy'
  img.alt = ''
  img.referrerPolicy = 'no-referrer'
  img.onerror = () => {
    if (items[0].small && img.src !== items[0].small) {
      img.src = items[0].small
      return
    }
    img.hidden = true
    button.classList.add('missing')
  }
  img.src = photoSource(items[0])
  button.append(img)
  if (!data.saved) button.append(element('span', pad(items.length), 'stack'))
  const info = element('figcaption', '')
  const source = element('a', data.date, 'outbound')
  source.href = data.permalink
  source.setAttribute('aria-label', 'Open Instagram post · ' + data.date)
  const heading = element('button', title, 'albumTitle')
  button.onclick = heading.onclick = () => openAlbum(data)
  info.append(source, heading)
  const expand = $('#expandCover svg').cloneNode(true)
  expand.classList.add('openAlbum')
  button.append(expand)
  figure.append(button)
  if (items.length > 1) {
    const previews = element('div', '', 'albumPreviews')
    for (let i = 1; i < Math.min(items.length, 5); i++) {
      const preview = element('button', '')
      preview.disabled = true
      const item = items[i]
      preview.setAttribute(
        'aria-label',
        title + ' · Open photograph ' + (i + 1),
      )
      const image = new Image()
      image.alt = ''
      image.loading = 'lazy'
      image.referrerPolicy = 'no-referrer'
      image.onload = () => {
        preview.disabled = false
      }
      image.onerror = () => {
        if (!item.url || image.src === item.url) return preview.remove()
        image.onerror = () => preview.remove()
        image.src = item.url
      }
      image.src = item.preview || item.small || item.url
      preview.append(image)
      if (i === 4 && items.length > 5)
        preview.append(element('span', '+' + (items.length - 5)))
      preview.onclick = () => openAlbum(data, i)
      previews.append(preview)
    }
    figure.append(previews)
  }
  figure.append(info)
  return figure
}

const albumsEl = $('#albums')
// Local covers are usable immediately, even when the remote feed times out.
const savedAlbums = [...albumsEl.querySelectorAll('figure')].map((figure) => {
  const img = figure.querySelector('img')
  return {
    saved: true,
    title: journalTitles.get(img.dataset.post) || 'Field notes',
    date: figure.querySelector('figcaption a').textContent.trim(),
    permalink: figure.querySelector('a').href,
    caption: '',
    items: [{ preview: img.src }],
  }
})
function featureAlbum(direction) {
  if (!albumsEl.firstElementChild) return
  if (direction > 0) albumsEl.append(albumsEl.firstElementChild)
  if (direction < 0) albumsEl.prepend(albumsEl.lastElementChild)
  const first = albumsEl.firstElementChild
  const index = $('#albumIndex')
  index.textContent =
    pad(first.dataset.number) + ' / ' + pad(albumsEl.childElementCount)
  index.setAttribute(
    'aria-label',
    first.querySelector('.albumTitle').textContent + ', ' + index.textContent,
  )
  if (direction && !reduced.matches)
    first.animate([{ opacity: 0.55 }, { opacity: 1 }], {
      duration: 360,
      easing: 'ease-out',
    })
}
function renderAlbums(data) {
  const focused = albumsEl.contains(document.activeElement)
  const previous = albumsEl.querySelector('figcaption a')?.href
  const figures = data.map(album)
  const selected = data.findIndex((item) => item.permalink === previous)
  if (selected > 0 && albumsEl.firstElementChild?.dataset.number > 1)
    figures.push(...figures.splice(0, selected))
  albumsEl.replaceChildren(...figures)
  $('.albumNav').hidden = figures.length < 2
  albumsEl.style.setProperty('--rows', Math.max(1, figures.length - 1))
  $('#albumTotal').hidden = !data.length
  const count = data.reduce((n, entry) => n + entry.items.length, 0)
  $('#albumTotal').textContent = data[0]?.saved
    ? count + ' saved previews'
    : data.length +
      (data.length === 1 ? ' album' : ' albums') +
      '  ·  ' +
      count +
      (count === 1 ? ' photograph' : ' photographs')
  featureAlbum(0)
  if (focused)
    albumsEl.querySelector('.albumCover')?.focus({ preventScroll: true })
}
$('.albumNav .prev').onclick = () => featureAlbum(-1)
$('.albumNav .next').onclick = () => featureAlbum(1)
swipe(albumsEl, (direction) => featureAlbum(direction))
$('#latest').addEventListener('keydown', (event) => {
  if (
    !['ArrowLeft', 'ArrowRight'].includes(event.key) ||
    albumsEl.childElementCount < 2
  )
    return
  event.preventDefault()
  featureAlbum(event.key === 'ArrowRight' ? 1 : -1)
  if (albumsEl.contains(event.target))
    albumsEl.querySelector('.albumCover').focus()
})
const refreshInterval = 5 * 60 * 1000
let lastCheck = 0,
  pendingFeed = false,
  feedVersion = ''
async function refreshInstagram() {
  if (
    document.hidden ||
    pendingFeed ||
    Date.now() - lastCheck < refreshInterval
  )
    return
  pendingFeed = true
  lastCheck = Date.now()
  const notice = $('#feedNotice')
  const retry = $('#retryFeed')
  retry.hidden = true
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(
      'https://feeds.behold.so/T76f21mAAeVJhrmPfFWS',
      {
        cache: 'no-store',
        credentials: 'omit',
        signal: controller.signal,
      },
    )
    if (!response.ok) throw Error('Feed unavailable')
    const data = await response.json()
    if (data.username !== 'lensofuday' || !Array.isArray(data.posts))
      throw Error('Unexpected feed')
    const version = JSON.stringify(
      data.posts.map((p) => [
        p.id,
        p.visibility,
        p.caption,
        p.children?.map((c) => c.id),
      ]),
    )
    if (version !== feedVersion) {
      const albums = data.posts.map(albumData).filter(Boolean)
      renderAlbums(albums)
      feedVersion = version
    }
    notice.hidden = albumsEl.childElementCount > 0
    notice.textContent = 'No recent photographs available.'
  } catch {
    notice.hidden = false
    notice.textContent = feedVersion
      ? 'Last available update'
      : 'Saved Instagram previews'
    retry.hidden = false
  } finally {
    clearTimeout(timeout)
    pendingFeed = false
  }
}
$('#retryFeed').onclick = () => {
  lastCheck = 0
  refreshInstagram()
}
function startJournal() {
  renderAlbums(savedAlbums)
  refreshInstagram()
  setInterval(refreshInstagram, refreshInterval)
  document.addEventListener('visibilitychange', refreshInstagram)
  window.addEventListener('online', () => {
    lastCheck = 0
    refreshInstagram()
  })
}
if ('IntersectionObserver' in window) {
  const journalObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      journalObserver.disconnect()
      startJournal()
    },
    { rootMargin: '100% 0px' },
  )
  journalObserver.observe($('#latest'))
} else startJournal()

// A hand-edited sequence, moving from deep blue into green, then warm light.
const colourSequence = [
  1, 3, 4, 2, 5, 34, 33, 32, 28, 37, 38, 39, 10, 8, 7, 9, 6, 11, 19, 20, 21, 22,
  23, 24, 25, 26, 27, 29, 36, 35, 18, 17, 13, 14, 15, 31, 12, 16, 30, 44, 43,
  45, 42, 41, 40,
]
const tableView = $('#tableView')
function initTable() {
  const sheet = $('#contactSheet')
  const density = [1.8, 1.4, 1, 0.75, 0.55]
  let size = 2,
    byColour = true,
    selection = [],
    ordered = [],
    previousList
  const rank = new Map(colourSequence.map((id, i) => [id, i]))
  const label = $('#tableLabel')
  function resize() {
    const columns = Math.max(
      2,
      Math.round(
        (sheet.clientWidth < 640 ? 4 : sheet.clientWidth < 980 ? 6 : 9) *
          density[size],
      ),
    )
    sheet.style.setProperty('--columns', columns)
    $('#smaller').disabled = size === 0
    $('#bigger').disabled = size === density.length - 1
  }
  function arrange() {
    ordered = selection
      .slice()
      .sort((a, b) =>
        byColour
          ? (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity)
          : a.id - b.id,
      )
    $('#byNumber').setAttribute('aria-pressed', !byColour)
    $('#byColour').setAttribute('aria-pressed', byColour)
    sheet.replaceChildren()
    label.textContent =
      ordered.length + (ordered.length === 1 ? ' photograph' : ' photographs')
    for (const [index, p] of ordered.entries()) {
      const button = element('button', '')
      const thumb = new Image()
      thumb.loading = 'lazy'
      thumb.src = image(p, 600)
      thumb.alt = p.alt || p.title
      button.append(thumb, element('span', pad(p.id)))
      button.onfocus = button.onpointerenter = () =>
        (label.textContent = pad(p.id) + '  /  ' + p.title)
      button.onclick = () => {
        list = ordered
        open(p)
      }
      if (!reduced.matches)
        button.animate(
          [
            { opacity: 0.25, transform: 'scale(.95)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 320, delay: Math.min(index, 45) * 8, fill: 'backwards' },
        )
      sheet.append(button)
    }
    sheet.scrollTop = 0
    resize()
  }
  $('#byColour').onclick = () => {
    byColour = true
    arrange()
  }
  $('#byNumber').onclick = () => {
    byColour = false
    arrange()
  }
  $('#smaller').onclick = () => {
    size--
    resize()
  }
  $('#bigger').onclick = () => {
    size++
    resize()
  }
  $('#closeTable').onclick = () => tableView.close()
  new ResizeObserver(() => {
    if (tableView.open) resize()
  }).observe(sheet)
  for (const button of document.querySelectorAll('.openTable')) {
    const home = !!button.closest('#home')
    if (home)
      button.querySelector('span').textContent =
        'All ' + photos.length + ' photos'
    button.disabled = false
    button.onclick = () => {
      previousList = list
      selection = home ? photos : list
      tableView.showModal()
      arrange()
    }
  }
  viewer.addEventListener('close', () => {
    if (tableView.open) {
      list = previousList
      const target = sheet.children[ordered.indexOf(current)]
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  })
  tableView.onclose = () => {
    sheet.replaceChildren()
    if (location.hash === '#saved') filters()
  }
}

const printView = $('#printView')
let printUrl,
  printRequest = 0
$('#postcard').onclick = async () => {
  pause()
  const token = ++printRequest
  const photo = current
  $('#printPreview').hidden =
    $('#savePrint').hidden =
    $('#sendPrint').hidden =
      true
  $('#printStatus').textContent = 'Preparing postcard…'
  printView.showModal()
  try {
    const { postcard } = await import('./postcard.js?v=vol2')
    const file = await postcard(photo, image(photo))
    if (token !== printRequest || !printView.open) return
    printUrl = URL.createObjectURL(file)
    $('#printPreview').src = $('#savePrint').href = printUrl
    $('#printPreview').alt = photo.title + ' by Udaykiran Jammula'
    $('#savePrint').download = file.name
    $('#printPreview').hidden = $('#savePrint').hidden = false
    $('#printStatus').textContent = ''
    const payload = { files: [file], title: photo.title }
    if (navigator.canShare?.(payload)) {
      $('#sendPrint').hidden = false
      $('#sendPrint').onclick = async () => {
        try {
          await navigator.share(payload)
        } catch (error) {
          if (error.name !== 'AbortError')
            $('#printStatus').textContent = 'Download the JPG to share it.'
        }
      }
    }
  } catch {
    $('#printStatus').textContent =
      'Could not prepare this photograph. Check your connection and try again.'
  }
}
$('#closePrint').onclick = () => printView.close()
printView.onclose = () => {
  printRequest++
  if (printUrl) URL.revokeObjectURL(printUrl)
  printUrl = null
}
