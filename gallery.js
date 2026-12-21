import * as T from './assets/three.js'

// Twelve wall bays form a closed room. Only the visible arc needs photographs.
const arc = Math.PI / 6
const width = 5.6
const radius = width / (2 * Math.tan(arc / 2))
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function surface(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function plaster(c, w, h) {
  c.fillStyle = '#524f4c'
  c.fillRect(0, 0, w, h)
  const pool = c.createRadialGradient(w / 2, 190, 36, w / 2, 305, 550)
  pool.addColorStop(0, '#fffdf6')
  pool.addColorStop(0.54, '#f5ead8d9')
  pool.addColorStop(1, '#c6bbaa00')
  c.fillStyle = pool
  c.fillRect(0, 0, w, h)
  const trim = c.createLinearGradient(0, 0, 0, h)
  for (const [y, color] of [
    [0, '#0009'],
    [0.06, '#0000'],
    [0.84, '#0000'],
    [1, '#130e0a56'],
  ])
    trim.addColorStop(y, color)
  c.fillStyle = trim
  c.fillRect(0, 0, w, h)
  const pixels = c.getImageData(0, 0, w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 9
    for (let j = 0; j < 3; j++) pixels.data[i + j] += noise
  }
  c.putImageData(pixels, 0, 0)
}

function oak(c, w, h) {
  c.fillStyle = '#624b38'
  c.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 64) {
    for (let x = -(((y / 64) * 170) % 512); x < w; x += 512) {
      c.fillStyle = 'hsl(31 24% ' + (46 + Math.random() * 6) + '%)'
      c.fillRect(x, y, 511, 63)
      for (let i = 0; i < 50; i++) {
        c.fillStyle = Math.random() > 0.5 ? '#45260510' : '#fff5ca10'
        c.fillRect(
          x + Math.random() * 280,
          y + Math.random() * 62,
          Math.random() * 225,
          1,
        )
      }
    }
  }
}

function caption(p) {
  return surface(512, 168, (c, w, h) => {
    c.fillStyle = '#e6dfce'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#26221c'
    c.font = '500 34px Display, serif'
    c.fillText(p.title, 26, 61, 460)
    c.font = '20px Mono, monospace'
    c.fillText('LENS OF UDAY   /   ' + String(p.id).padStart(3, '0'), 26, 126)
  })
}

function dispose(group, shared = []) {
  group.traverse((obj) => {
    obj.geometry?.dispose()
    if (shared.includes(obj.material)) return
    obj.material?.map?.dispose()
    obj.material?.dispose()
  })
  group.removeFromParent()
}

export function buildGallery(renderer) {
  const canvas = renderer.domElement
  const space = new T.Scene()
  const camera = new T.PerspectiveCamera(42, 1, 0.1, 50)
  const loader = new T.TextureLoader()
  const walls = [],
    works = new Map()
  const settings = { wall: 0, frame: 0, place: 0, close: false }
  let alive = true,
    target = 0,
    angle = 0,
    zoom = 0,
    raf = 0,
    focus,
    activeList,
    renderQueued = false
  const wallMap = surface(768, 768, plaster)
  const floorMap = surface(1024, 1024, oak)
  floorMap.wrapS = floorMap.wrapT = T.RepeatWrapping
  floorMap.repeat.set(5, 5)
  floorMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const wallMaterial = new T.MeshBasicMaterial({ map: wallMap })
  const trim = new T.MeshBasicMaterial()
  const dark = new T.MeshBasicMaterial({ color: 0x231f1c })
  const luminous = new T.MeshBasicMaterial({ color: 0xffebc5 })
  const mat = new T.MeshBasicMaterial({ color: 0xf6f1e8 })
  const shadowMap = surface(256, 256, (c) => {
    c.shadowColor = '#000'
    c.shadowBlur = 11
    c.fillRect(22, 22, 212, 212)
  })
  const shadow = new T.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  })
  function box(parent, w, h, d, material, x, y, z) {
    const obj = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    parent.add(obj)
    obj.position.set(x, y, z)
    return obj
  }
  function panel(parent, w, h, material, x, y, z) {
    const obj = new T.Mesh(new T.PlaneGeometry(w, h), material)
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  space.background = new T.Color(0x625b51)
  const ceilingMap = surface(512, 512, (c) => {
    const shade = c.createRadialGradient(256, 256, 0, 256, 256, 225)
    shade.addColorStop(0, '#191715')
    shade.addColorStop(0.82, '#413b35')
    shade.addColorStop(1, '#756e63')
    c.fillStyle = shade
    c.fillRect(0, 0, 512, 512)
  })
  panel(
    space,
    24,
    24,
    new T.MeshBasicMaterial({ map: ceilingMap }),
    0,
    2.83,
    0,
  ).rotation.x = Math.PI / 2
  const floor = panel(
    space,
    28,
    28,
    new T.MeshBasicMaterial({ map: floorMap, color: 0xcabaa4 }),
    0,
    -2.42,
    0,
  )
  floor.rotation.x = -Math.PI / 2
  const glow = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    opacity: 0.27,
    map: surface(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
      g.addColorStop(0, '#fff5d6')
      g.addColorStop(1, '#ffde9900')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
    }),
  })
  for (let n = 0; n < 12; n++) {
    const bay = new T.Group()
    bay.rotation.y = -arc * n
    bay.position.set(radius * Math.sin(arc * n), 0, -radius * Math.cos(arc * n))
    walls.push(bay)
    space.add(bay)
    panel(bay, width + 0.01, 5.24, wallMaterial, 0, 0.2, 0)
    box(bay, width, 0.085, 0.05, dark, 0, -2.38, 0.02)
    box(bay, width, 0.04, 0.04, luminous, 0, 2.7, 0.035)
    box(bay, width, 0.16, 0.26, dark, 0, 2.79, 0.12)
    panel(bay, 5.5, 6.4, glow, 0, -2.415, 1.25).rotation.x = -Math.PI / 2
    const railLength = width * (1 - 1.24 / radius)
    box(bay, railLength, 0.06, 0.075, dark, 0, 2.68, 1.24)
    const lamp = new T.Group()
    lamp.position.set(0, 2.5, 1.24)
    lamp.rotation.x = 0.52
    bay.add(lamp)
    const fixture = new T.Mesh(
      new T.CylinderGeometry(0.11, 0.11, 0.27, 20),
      dark,
    )
    const bulb = new T.Mesh(new T.CircleGeometry(0.084, 20), luminous)
    bulb.rotation.x = Math.PI / 2
    bulb.position.y = -0.137
    lamp.add(fixture, bulb)
  }
  function updateMaterials() {
    wallMaterial.color.set([0xfff9ed, 0x87988b, 0x53545b][settings.wall])
    trim.color.set([0x17181a, 0x73411e, 0xd6b57b][settings.frame])
    for (const { group } of works.values())
      group.position.y = [0, 0.26, -0.24][settings.place]
  }
  function mount(p, n) {
    const group = new T.Group()
    walls[((n % 12) + 12) % 12].add(group)
    const ratio = p.width / p.height
    const h = Math.min(2.72, 4.06 / ratio)
    const w = h * ratio
    panel(
      group,
      (w + 0.42) * 1.2,
      (h + 0.42) * 1.2,
      shadow,
      0.025,
      -0.085,
      0.005,
    )
    const outer = box(group, w + 0.42, h + 0.42, 0.12, trim, 0, 0, 0.075)
    outer.userData.slot = n
    panel(group, w + 0.34, h + 0.34, mat, 0, 0, 0.137)
    const print = panel(
      group,
      w,
      h,
      new T.MeshBasicMaterial({ color: 0x393734 }),
      0,
      0,
      0.14,
    )
    panel(
      group,
      0.64,
      0.21,
      new T.MeshBasicMaterial({ map: caption(p) }),
      w / 2 - 0.11,
      -h / 2 - 0.435,
      0.012,
    )
    const work = { group, outer, p }
    works.set(n, work)
    work.ready = loader
      .loadAsync('images/' + p.id + '-1440.webp')
      .then((texture) => {
        if (!alive || works.get(n) !== work) {
          texture.dispose()
          return
        }
        texture.colorSpace = T.SRGBColorSpace
        print.material.map = texture
        print.material.color.set(0xffffff)
        print.material.needsUpdate = true
        requestRender()
      })
      .catch(() => {
        work.failed = true
      })
    return work
  }
  function draw() {
    if (!alive || !canvas.clientHeight || !canvas.clientWidth) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (
      canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(h * renderer.getPixelRatio())
    )
      renderer.setSize(w, h, false)
    camera.aspect = w / h
    const viewHeight = Math.max(6.05 / camera.aspect, 6.8)
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(viewHeight / (2 * radius)))
    camera.updateProjectionMatrix()
    const viewWidthNeeded = 4.68
    const travel =
      zoom *
      Math.min(0.305, 1 - viewWidthNeeded / (viewHeight * camera.aspect)) *
      radius
    camera.position.set(
      travel * Math.sin(angle),
      0.025,
      -travel * Math.cos(angle),
    )
    camera.rotation.y = -angle
    renderer.render(space, camera)
  }
  function requestRender() {
    if (renderQueued || !alive) return
    renderQueued = true
    requestAnimationFrame(() => {
      renderQueued = false
      draw()
    })
  }
  function animate() {
    cancelAnimationFrame(raf)
    const from = angle,
      end = target * arc,
      startZoom = zoom,
      endZoom = Number(settings.close)
    const start = performance.now()
    const duration =
      reduced.matches || Math.abs(end - from) > arc * 2.1 ? 0 : 760
    function tick(now) {
      if (!alive) return
      const t = duration
        ? Math.min(1, Math.max(0, (now - start) / duration))
        : 1
      const mix = t * t * (3 - 2 * t)
      angle = from + (end - from) * mix
      zoom = startZoom + (endZoom - startZoom) * mix
      draw()
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    tick(start)
  }
  async function show(p, list) {
    const previous = focus
    const index = list.indexOf(p)
    let delta = index - list.indexOf(previous)
    if (delta > list.length / 2) delta -= list.length
    if (delta < -list.length / 2) delta += list.length
    if (activeList !== list || Math.abs(delta) > 2) {
      target = 0
      angle = 0
      activeList = list
    } else target += delta
    focus = p
    const selection = new Map()
    for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
      if (selection.size >= list.length) break
      if (list.length === 2 && offset === -1) continue
      selection.set(
        target + offset,
        list[(index + offset + list.length) % list.length],
      )
    }
    for (const [n, work] of works) {
      if (selection.get(n) !== work.p || work.failed) {
        dispose(work.group, [mat, shadow, trim])
        works.delete(n)
      }
    }
    for (const [n, photo] of selection) if (!works.has(n)) mount(photo, n)
    updateMaterials()
    animate()
    const center = works.get(target)
    await center.ready
    if (center.failed && alive && focus === p)
      throw Error('Photograph unavailable')
  }
  function pick(event) {
    const ray = new T.Raycaster()
    ray.setFromCamera(
      {
        x: (event.offsetX / canvas.clientWidth) * 2 - 1,
        y: 1 - (event.offsetY / canvas.clientHeight) * 2,
      },
      camera,
    )
    const hit = ray.intersectObjects(
      [...works.values()].map((work) => work.outer),
      false,
    )[0]
    if (hit) return hit.object.userData.slot - target
  }
  const resize = new ResizeObserver(requestRender)
  resize.observe(canvas)
  return {
    show,
    pick,
    adjust(key) {
      if (key === 'close') {
        settings.close = !settings.close
        animate()
        return settings.close
      }
      settings[key] = (settings[key] + 1) % 3
      updateMaterials()
      draw()
      return settings[key]
    },
    dispose() {
      alive = false
      resize.disconnect()
      cancelAnimationFrame(raf)
      dispose(space)
      works.clear()
    },
  }
}
