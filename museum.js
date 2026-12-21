import { buildGallery } from './gallery.js?v=edition16'
import * as T from './assets/three.js'

export function create(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.1, 60)
  scene.background = new T.Color(0x0b0b0b)
  const settings = { aperture: 0 }
  let gallery
  let group,
    iris,
    active = false,
    dx = 0,
    dy = 0
  function mesh(parent, geo, color, x, y, z) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function box(parent, w, h, d, color, x, y, z) {
    return mesh(parent, new T.BoxGeometry(w, h, d), color, x, y, z)
  }
  function buildLens() {
    group = new T.Group()
    scene.add(group)
    const cylinder = (r, z, color, depth) => {
      const m = mesh(
        group,
        new T.CylinderGeometry(r, r, depth, 96),
        color,
        0,
        0,
        z,
      )
      m.rotation.x = Math.PI / 2
      m.material.metalness = 0.42
      m.material.roughness = 0.36
      return m
    }
    cylinder(1.44, -0.7, 0x343337, 2)
    for (let i = 0; i < 120; i++) {
      const a = (i * Math.PI) / 60
      const rib = box(
        group,
        0.038,
        0.055,
        0.9,
        0x212123,
        1.45 * Math.sin(a),
        1.45 * Math.cos(a),
        -0.65,
      )
      rib.rotation.z = -a
    }
    ;[0x171718, 0xb69259, 0x171718, 0x484545, 0x111114, 0x282931].forEach(
      (c, i) => cylinder(1.49 - i * 0.065, 0.33 + i * 0.095, c, 0.099),
    )
    cylinder(1.08, 0.81, 0x173348, 0.05)
    iris = new T.Group()
    group.add(iris)
    for (let i = 0; i < 9; i++) {
      const blade = mesh(
        iris,
        new T.CircleGeometry(0.39, 3),
        i % 2 ? 0x454855 : 0x333741,
        0,
        0,
        0.85 + i * 0.002,
      )
      blade.rotation.z = (i * 2 * Math.PI) / 9
    }
    cylinder(0.34, 0.9, 0x050608, 0.04)
    const dome = mesh(
      group,
      new T.SphereGeometry(1.08, 64, 32),
      0x4089b0,
      0,
      0,
      0.91,
    )
    dome.scale.z = 0.32
    Object.assign(dome.material, {
      transparent: true,
      opacity: 0.28,
      roughness: 0.1,
    })
  }
  function render() {
    if (!active || !canvas.clientWidth || !canvas.clientHeight) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const z = Math.max(5.9, 4.8 / camera.aspect)
    camera.position.set(dx * 1.15, dy * 0.6, z)
    camera.lookAt(0, 0, 0)

    group.rotation.set(0.14 + dy * 0.35, -0.35 + dx * 0.65, 0)
    iris.children.forEach((blade, i) => {
      const a = (i * 2 * Math.PI) / 9
      const r = [0.68, 0.49, 0.81][settings.aperture]
      blade.position.x = Math.cos(a) * r
      blade.position.y = Math.sin(a) * r
    })
    renderer.render(scene, camera)
  }
  function clear() {
    gallery?.dispose()
    gallery = null
    active = false
    scene.traverse((o) => {
      o.geometry?.dispose()
      o.material?.map?.dispose()
      o.material?.dispose()
      o.shadow?.dispose()
    })
    scene.clear()
  }
  async function show(p, lens, list) {
    if (!lens) {
      if (active) clear()
      gallery ??= buildGallery(renderer)
      await gallery.show(p, list)
      return
    }
    clear()
    dx = dy = 0
    buildLens()
    const light = new T.SpotLight(0xfff3df, 58, 20, 0.96, 0.95)
    light.position.set(-1.6, 3.6, 3.8)
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    scene.add(light, new T.HemisphereLight(0xfffaff, 0xb2a597, 1.35))
    active = true
    render()
  }
  new ResizeObserver(render).observe(canvas)
  canvas.onpointermove = (e) => {
    if (!active || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return
    dx = (e.offsetX / canvas.clientWidth) * 2 - 1
    dy = 1 - (e.offsetY / canvas.clientHeight) * 2
    render()
  }
  return {
    clear,
    show,
    pick(event) {
      return gallery?.pick(event)
    },
    adjust(key) {
      if (gallery) return gallery.adjust(key)
      settings[key] = (settings[key] + 1) % 3
      render()
    },
  }
}
