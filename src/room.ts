import Konva from 'konva'
import type { Progress } from './model'

type RoomAction = 'lamp' | 'radio' | 'curtains' | 'fireplace' | 'cat' | 'window'
type RoomCallbacks = { onToggle: (action: RoomAction) => void; onMove: (item: string, x: number, y: number) => void }

const W = 480
const H = 190
const C = {
  ink: '#58473e', outline: '#735447', wood: '#9b674d', woodLight: '#bd8663', woodShade: '#795142',
  cream: '#f3e6d2', wall: '#eacdb1', wallLight: '#f2dcc3', floor: '#c99472', floorLight: '#d7a785',
  sage: '#789273', sageLight: '#9db18d', peach: '#d98f7f', rose: '#bd7d78', gold: '#f0cb83',
}

let activeStage: Konva.Stage | undefined
let activeObserver: ResizeObserver | undefined
let activeWeatherAnimation: Konva.Animation | undefined

function rect(parent: Konva.Container, x: number, y: number, width: number, height: number, fill: string, stroke?: string, radius = 0) {
  const node = new Konva.Rect({ x, y, width, height, fill, stroke, strokeWidth: stroke ? 1 : 0, cornerRadius: radius, perfectDrawEnabled: false, listening: false })
  parent.add(node)
  return node
}
function pixel(parent: Konva.Container, x: number, y: number, color: string, size = 2) { rect(parent, x, y, size, size, color) }
function group(parent: Konva.Container, x: number, y: number, name: string, draggable = false) {
  const node = new Konva.Group({ x, y, name, draggable, dragBoundFunc: pos => ({ x: Math.max(8, Math.min(W - 75, pos.x)), y: Math.max(28, Math.min(H - 54, pos.y)) }) })
  parent.add(node)
  return node
}
function hitRegion(parent: Konva.Container, x: number, y: number, width: number, height: number) {
  parent.add(new Konva.Rect({ x, y, width, height, fill: 'rgba(0,0,0,0.001)', listening: true, perfectDrawEnabled: false }))
}
function itemPosition(state: Progress, item: string, fallback: { x: number; y: number }) {
  return state.itemPositions[item] ?? fallback
}
function clickable(node: Konva.Node, action: RoomAction, callbacks: RoomCallbacks, bounds: { width: number; height: number; x?: number; y?: number }) {
  node.name(action)
  node.on('mouseenter', () => { if (node.getStage()) node.getStage()!.container().style.cursor = 'pointer' })
  node.on('mouseleave', () => { if (node.getStage()) node.getStage()!.container().style.cursor = 'default' })
  hitRegion(node as Konva.Container, bounds.x ?? -2, bounds.y ?? -2, bounds.width, bounds.height)
  node.on('click tap', () => callbacks.onToggle(action))
}

function drawWindow(layer: Konva.Layer, state: Progress, callbacks: RoomCallbacks, night: boolean) {
  const g = group(layer, 41, 20, 'window')
  rect(g, 2, 0, 115, 75, '#eee5d7', C.outline)
  rect(g, 8, 6, 103, 63, night ? '#6d7390' : '#d4ab91')
  rect(g, 10, 8, 99, 34, night ? '#646b8b' : '#9dc4be')
  rect(g, 10, 42, 99, 27, night ? '#8885a0' : '#e7c2a2')
  // distant rooftops and pines make the window feel like a place, not a flat patch of sky
  rect(g, 10, 52, 99, 17, night ? '#535c75' : '#93a78a')
  rect(g, 18, 48, 19, 9, night ? '#5b637e' : '#b98475')
  rect(g, 70, 47, 22, 11, night ? '#626a82' : '#ba8977')
  for (const [x, y, color] of [[19, 40, '#66836f'], [28, 34, '#759277'], [95, 38, '#708c72'], [101, 31, '#829b7c']] as const) {
    rect(g, x, y, 3, 17, night ? '#465e5a' : color); rect(g, x - 3, y + 4, 9, 6, night ? '#59736a' : color)
  }
  const skyLight = night ? '#f7e5b1' : state.dayOffset % 4 === 3 ? '#edb373' : '#fff0b8'
  const celestial = new Konva.Circle({ x: night ? 91 : 24, y: 21, radius: 6, fill: skyLight, listening: false })
  g.add(celestial)
  if (night) for (const [x, y] of [[25, 17], [47, 29], [73, 12], [99, 34], [58, 18]]) pixel(g, x, y, '#faf1d1', 1.5)
  rect(g, 54, 5, 3, 64, '#eee5d7'); rect(g, 8, 34, 103, 3, '#eee5d7')
  // curtains have a gathered valance, fold highlights, and click hit areas
  if (state.toggles.curtains !== false) {
    rect(g, 0, 0, 14, 77, C.rose, C.outline); rect(g, 105, 0, 14, 77, C.rose, C.outline)
    rect(g, 2, 4, 3, 68, '#d69283'); rect(g, 9, 4, 2, 68, '#a96b6a'); rect(g, 108, 4, 3, 68, '#d69283')
    rect(g, -1, -3, 121, 7, '#a77761', C.outline)
    for (let i = 0; i < 10; i++) rect(g, 5 + i * 12, -2, 3, 4, '#f1d7b9')
  }
  rect(g, -4, 74, 127, 5, '#b17b60', C.outline)
  clickable(g, 'window', callbacks, { width: 127, height: 81, x: -4, y: -4 })
}

function drawBookcase(layer: Konva.Layer, x: number, y: number, draggable: boolean, callbacks: RoomCallbacks, item = 'bookshelf', level = 0) {
  const g = group(layer, x, y, item, draggable)
  rect(g, 0, 3, 46, 53, '#754d3d', '#624537')
  rect(g, 3, 6, 40, 47, '#b47b56')
  const palette = ['#718876', '#d7ad70', '#c27d72', '#70879a', '#e1c99f', '#a77758']
  for (let row = 0; row < 3; row++) {
    const sy = 9 + row * 14
    rect(g, 4, sy + 11, 38, 3, '#704b3d')
    let sx = 7
    for (let i = 0; sx < 40; i++) {
      const bw = [4, 5, 6, 4, 7][(i + row) % 5]
      rect(g, sx, sy + (i % 2), bw, 9 - i % 3, palette[(i + row * 2) % palette.length])
      const shine = rect(g, sx + 1, sy + 2, 1, 5, '#fff4d9'); shine.opacity(0.28)
      sx += bw + 2
    }
  }
  if (level > 0) {
    rect(g, 36, 6, 5, 3, '#e7c87d', undefined, 1)
    pixel(g, 37, 3, '#93a879', 3); pixel(g, 40, 2, '#b0bd8f', 2)
    if (level > 1) { rect(g, 34, 23, 7, 2, '#d8b36f'); rect(g, 35, 24, 5, 4, '#e5c580') }
  }
  rect(g, 4, 55, 5, 3, '#684636'); rect(g, 37, 55, 5, 3, '#684636')
  if (draggable) { hitRegion(g, 0, 0, 46, 59); g.on('dragend', () => callbacks.onMove(item, g.x(), g.y())) }
  return g
}

function drawLamp(layer: Konva.Layer, state: Progress, callbacks: RoomCallbacks) {
  const g = group(layer, 391, 43, 'lamp')
  if (state.toggles.lamp !== false) {
    const glow = new Konva.Ellipse({ x: 13, y: 46, radiusX: 31, radiusY: 46, fill: '#f3d895', opacity: 0.14, listening: false }); g.add(glow)
    rect(g, -7, 47, 40, 4, '#f3d895', undefined, 2)
  }
  rect(g, 11, 15, 3, 31, '#846344'); rect(g, 5, 45, 15, 3, '#846344', undefined, 2)
  rect(g, 1, 7, 24, 10, state.toggles.lamp === false ? '#bd9c78' : '#f6d88d', '#987354', 3)
  rect(g, 5, 3, 16, 5, '#f2dfb4', '#987354', 3)
  rect(g, 10, 18, 5, 2, '#d9bf88')
  clickable(g, 'lamp', callbacks, { x: -12, y: -4, width: 50, height: 58 })
}

function drawSofa(layer: Konva.Layer) {
  const g = group(layer, 227, 96, 'sofa')
  // shadow, short wooden feet, rounded upholstered frame and stitched cushions
  const shadow = rect(g, 4, 39, 115, 8, '#87644f', undefined, 4); shadow.opacity(0.22)
  rect(g, 10, 36, 7, 8, '#765341'); rect(g, 104, 36, 7, 8, '#765341')
  rect(g, 0, 10, 15, 29, '#a66d60', '#80564f', 4); rect(g, 105, 10, 15, 29, '#a66d60', '#80564f', 4)
  rect(g, 7, 4, 106, 31, '#b87969', '#80564f', 5)
  rect(g, 12, 7, 96, 20, '#d39a83', undefined, 4)
  rect(g, 14, 9, 29, 17, '#e4b59a', '#bd8876', 4); rect(g, 46, 9, 30, 17, '#e9c2a4', '#bd8876', 4); rect(g, 79, 9, 26, 17, '#e4b59a', '#bd8876', 4)
  rect(g, 44, 9, 2, 16, '#c48e79'); rect(g, 77, 9, 2, 16, '#c48e79')
  pixel(g, 19, 13, '#f4d4b7', 3); pixel(g, 97, 20, '#f4d4b7', 2)
  rect(g, 9, 29, 102, 5, '#a66d60', undefined, 2)
}

function drawPlant(layer: Konva.Layer, state: Progress, x = 64, y = 126, draggable = false, callbacks?: RoomCallbacks, item = 'plant') {
  const g = group(layer, x, y, item, draggable)
  rect(g, -11, 0, 23, 3, '#c18b69', '#98654e', 1)
  rect(g, -8, 3, 17, 15, '#b87658', '#8d5c48', 2); rect(g, -5, 4, 5, 12, '#cf9571'); rect(g, -8, 17, 17, 2, '#8f5b47')
  const h = Math.min(34, 12 + state.plantGrowth * 1.4 + (state.upgrades[item] ?? 0) * 3)
  rect(g, -1, -h + 12, 2, h - 12, '#547551')
  const leaves: Array<[number, number, number, number, string]> = [
    [-10, -h + 7, 12, 5, '#718e68'], [1, -h + 1, 13, 6, '#87a176'], [-15, -h + 16, 13, 6, '#7f9a70'], [2, -h + 15, 12, 5, '#698762'], [-7, -h + 23, 10, 4, '#98ad7e'],
  ]
  for (const [lx, ly, lw, lh, color] of leaves) { rect(g, lx, ly, lw, lh, color, '#5f7d5d', 3); rect(g, lx + lw / 2, ly + 1, 1, lh - 2, '#bed0a0') }
  if (draggable && callbacks) { hitRegion(g, -17, -23, 34, 45); g.on('dragend', () => callbacks.onMove(item, g.x(), g.y())) }
  return g
}

function drawCat(layer: Konva.Layer, callbacks: RoomCallbacks) {
  const g = group(layer, 91, 132, 'cat')
  // tail, rounded loaf and pointed ears
  const tail = new Konva.Line({ points: [28, 12, 37, 12, 39, 18, 34, 22], stroke: '#b87c56', strokeWidth: 5, lineCap: 'square', lineJoin: 'round' }); g.add(tail)
  rect(g, 4, 9, 30, 16, '#c68d62', '#966744', 6); rect(g, 8, 3, 23, 17, '#d6a477', '#966744', 5)
  const ear1 = new Konva.Line({ points: [9, 7, 10, 0, 16, 5], closed: true, fill: '#c88d63', stroke: '#966744', strokeWidth: 1 }); g.add(ear1)
  const ear2 = new Konva.Line({ points: [24, 5, 30, 0, 31, 9], closed: true, fill: '#c88d63', stroke: '#966744', strokeWidth: 1 }); g.add(ear2)
  rect(g, 14, 10, 2, 2, '#587558'); rect(g, 25, 10, 2, 2, '#587558'); pixel(g, 20, 14, '#8d5d53', 2)
  rect(g, 14, 16, 9, 2, '#f0d5ad', undefined, 1); rect(g, 13, 24, 5, 3, '#a06e4c'); rect(g, 27, 24, 5, 3, '#a06e4c')
  // little bandana
  const scarf = new Konva.Line({ points: [11, 18, 27, 18, 20, 24], closed: true, fill: '#d98b7e', listening: false }); g.add(scarf)
  clickable(g, 'cat', callbacks, { width: 44, height: 31, x: -3, y: -2 })
}

function drawFireplace(layer: Konva.Layer, state: Progress, callbacks: RoomCallbacks) {
  const g = group(layer, 429, 83, 'fireplace')
  rect(g, 0, 0, 38, 55, '#8c5948', '#694538', 2); rect(g, 4, 5, 30, 45, '#d8ad83', '#9c7059', 1)
  rect(g, 9, 14, 20, 30, '#765548', '#624337', 2); rect(g, 12, 36, 14, 4, '#d6a473')
  if (state.toggles.fireplace !== false) {
    const fire = new Konva.Line({ points: [15, 37, 12, 29, 17, 31, 20, 19, 24, 29, 28, 27, 25, 38], closed: true, fill: '#eea05e', listening: false }); g.add(fire)
    const inner = new Konva.Line({ points: [18, 37, 17, 31, 21, 26, 24, 36], closed: true, fill: '#f7d58a', listening: false }); g.add(inner)
  }
  rect(g, -3, -3, 44, 6, '#754b3c', undefined, 2)
  clickable(g, 'fireplace', callbacks, { x: -4, y: -5, width: 46, height: 63 })
}

export function drawRoom(container: HTMLDivElement | null, state: Progress, callbacks: RoomCallbacks): Konva.Stage | undefined {
  activeWeatherAnimation?.stop(); activeWeatherAnimation = undefined
  activeObserver?.disconnect(); activeObserver = undefined
  activeStage?.destroy(); activeStage = undefined
  if (!container) return
  container.replaceChildren()
  const stage = new Konva.Stage({ container, width: W, height: H })
  stage.container().style.imageRendering = 'pixelated'
  stage.container().style.touchAction = 'none'
  const background = new Konva.Layer({ listening: false }), windowLayer = new Konva.Layer(), weatherLayer = new Konva.Layer({ listening: false }), farFurniture = new Konva.Layer(), furniture = new Konva.Layer(), foreground = new Konva.Layer()
  stage.add(background, windowLayer, weatherLayer, farFurniture, furniture, foreground)

  const hour = (new Date().getHours() + state.dayOffset * 6 + 24) % 24
  const night = hour < 6 || hour > 19
  rect(background, 0, 0, W, H, C.wall)
  rect(background, 0, 0, W, 17, '#d9ae91')
  rect(background, 0, 15, W, 3, '#b67e64')
  for (let x = 0; x < W; x += 48) {
    rect(background, x + 2, 2, 43, 12, x % 96 ? '#e2b99a' : '#dfb294')
    rect(background, x + 3, 3, 40, 2, '#edc8a7')
  }
  // subtle wallpaper details keep the wall from feeling empty
  for (let x = 185; x < 480; x += 29) for (let y = 28 + (x % 3) * 7; y < 86; y += 31) pixel(background, x, y, '#dfbda2', 2)
  drawWindow(windowLayer, state, callbacks, night)
  if (state.weather !== 'clear') {
    const weatherWindow = new Konva.Group({ x: 49, y: 26, clipX: 0, clipY: 0, clipWidth: 103, clipHeight: 63, listening: false })
    weatherLayer.add(weatherWindow)
    const particles = Array.from({ length: state.weather === 'rain' ? 24 : 18 }, (_, index) => {
      const x = 3 + ((index * 37 + 11) % 94), y = (index * 17) % 62
      const drop = state.weather === 'rain'
        ? new Konva.Line({ points: [x, y, x - 2, y + 8], stroke: '#e2f0f0', strokeWidth: 1, opacity: 0.78, listening: false })
        : new Konva.Rect({ x, y, width: 2, height: 2, fill: '#fff8df', opacity: 0.9, listening: false })
      weatherWindow.add(drop)
      return { node: drop, speed: (state.weather === 'rain' ? 0.075 : 0.026) + (index % 5) * (state.weather === 'rain' ? 0.012 : 0.006), drift: (index % 2 ? 1 : -1) * (state.weather === 'rain' ? 0.012 : 0.02), phase: index * 0.71 }
    })
    activeWeatherAnimation = new Konva.Animation(frame => {
      if (!frame) return
      const delta = Math.min(frame.timeDiff, 48)
      for (const particle of particles) {
        const position = particle.node.position()
        let y = position.y + particle.speed * delta
        if (y > 66) y = -5 - (particle.phase % 1) * 10
        const sway = state.weather === 'snow' ? Math.sin(frame.time / 420 + particle.phase) * 0.55 : 0
        particle.node.position({ x: position.x + particle.drift * delta + sway, y })
        if (position.x < -2) particle.node.x(101)
        if (position.x > 105) particle.node.x(1)
      }
    }, weatherLayer)
    activeWeatherAnimation.start()
  }

  // Room-specific built-in details, drawn as their own little scenes.
  if (state.room === 'kitchen') {
    rect(farFurniture, 410, 43, 53, 48, '#e7d5b9', '#a47b60', 2); rect(farFurniture, 414, 47, 45, 20, '#bed0c4', '#8d9b87', 1)
    rect(farFurniture, 414, 70, 45, 4, '#9b684d'); rect(farFurniture, 416, 75, 41, 13, '#f3e6d2', '#b99b7d', 1)
    rect(farFurniture, 435, 78, 3, 5, '#bd8063')
    rect(farFurniture, 419, 33, 34, 5, '#9a684e', undefined, 2); rect(farFurniture, 423, 29, 25, 5, '#d7ad70', undefined, 2)
  } else if (state.room === 'library') {
    drawBookcase(farFurniture, 406, 33, false, callbacks, 'room-library')
    rect(farFurniture, 412, 95, 44, 3, '#8e6049'); rect(farFurniture, 417, 98, 3, 18, '#8e6049'); rect(farFurniture, 447, 98, 3, 18, '#8e6049')
  } else if (state.room === 'balcony') {
    rect(farFurniture, 40, 96, 118, 3, '#8b7660'); rect(farFurniture, 44, 99, 3, 17, '#8b7660'); rect(farFurniture, 151, 99, 3, 17, '#8b7660'); rect(farFurniture, 46, 106, 106, 2, '#ae9475')
    for (const [x, y] of [[57, 99], [103, 100], [136, 99]]) { rect(farFurniture, x, y - 10, 13, 10, '#71906e', undefined, 3); rect(farFurniture, x + 4, y - 17, 8, 8, '#90a779', undefined, 3); rect(farFurniture, x + 1, y, 3, 12, '#b17a58') }
  } else if (state.room === 'studio') {
    rect(farFurniture, 405, 43, 54, 4, '#8b5b45'); rect(farFurniture, 410, 47, 4, 34, '#a36f54'); rect(farFurniture, 451, 47, 4, 34, '#a36f54')
    rect(farFurniture, 416, 53, 15, 16, '#ead3aa', '#8b5b45'); rect(farFurniture, 435, 51, 14, 18, '#d99b77', '#8b5b45')
    rect(farFurniture, 417, 74, 28, 4, '#87614d'); rect(farFurniture, 421, 78, 3, 12, '#87614d'); rect(farFurniture, 438, 78, 3, 12, '#87614d')
  } else {
    // a small framed print and picture rail balance the large window
    rect(farFurniture, 408, 38, 41, 35, '#f2e4cf', '#a7795f'); rect(farFurniture, 412, 42, 33, 27, '#d8c8a8')
    rect(farFurniture, 414, 59, 29, 8, '#8c9c80'); rect(farFurniture, 418, 49, 8, 10, '#d6a17d'); rect(farFurniture, 430, 46, 8, 13, '#b87968')
    rect(farFurniture, 402, 80, 54, 4, '#a77a5c')
  }

  // floorboards, baseboard and a warm grounding shadow
  rect(background, 0, 88, W, 5, '#c09274'); rect(background, 0, 93, W, H - 93, C.floor)
  rect(background, 0, 93, W, 3, '#edd0b2')
  for (let y = 101; y < H; y += 13) {
    rect(background, 0, y, W, 1, '#bd876b')
    for (let x = (y % 2) * 37; x < W; x += 112) rect(background, x, y - 5, 1, 6, '#bd876b')
  }
  const rugShadow = rect(background, 154, 152, 199, 12, '#95674f', undefined, 5); rugShadow.opacity(0.16)

  // rug: woven border, repeating stitches, and four small tassels
  if (state.selected.includes('rug')) {
    const rugLevel = state.upgrades.rug ?? 0
    rect(background, 167, 150, 177, 27, rugLevel > 1 ? '#a87569' : '#bb8168', '#8c5c4d', 5)
    rect(background, 172, 154, 167, 19, rugLevel > 1 ? '#c99588' : '#d9a787', '#c48d72', 4)
    rect(background, 181, 159, 149, 9, '#e8c4a1', undefined, 3)
    for (let x = 186; x < 325; x += 12) { rect(background, x, 156, 4, 2, '#c98d73', undefined, 1); rect(background, x, 168, 4, 2, '#c98d73', undefined, 1) }
    for (let y = 156; y < 171; y += 7) { pixel(background, 177, y, '#f1d5b3', 2); pixel(background, 332, y, '#f1d5b3', 2) }
    for (let x = 176; x < 338; x += 13) { rect(background, x, 147, 2, 4, '#e1b48f'); rect(background, x, 176, 2, 3, '#e1b48f') }
    if (rugLevel > 0) for (let x = 188; x < 324; x += 24) { rect(background, x, 162, 8, 2, '#b97970', undefined, 1); pixel(background, x + 3, 161, '#f5dbc0') }
  }

  drawBookcase(farFurniture, 168, 38, false, callbacks, 'wall-bookshelf')
  drawLamp(farFurniture, state, callbacks)
  if (state.selected.includes('fireplace')) drawFireplace(farFurniture, state, callbacks)
  drawSofa(furniture)

  // coffee table has turned legs, a lower shelf and a tiny tea set
  const table = group(furniture, 357, 111, 'table')
  rect(table, 8, 24, 57, 5, '#966349', undefined, 2); rect(table, 12, 29, 4, 16, '#81553f'); rect(table, 57, 29, 4, 16, '#81553f')
  rect(table, 0, 9, 72, 7, '#9e674a', '#78503d', 3); rect(table, 4, 10, 64, 2, '#d3a079')
  rect(table, 15, 18, 11, 4, '#d8ac7b'); rect(table, 18, 14, 5, 4, '#c89069')
  rect(table, 44, 2, 12, 8, '#f1e3ca', '#ab8468', 2); rect(table, 55, 4, 3, 4, '#f1e3ca', '#ab8468', 1); rect(table, 46, 1, 8, 2, '#a6755b')
  pixel(table, 51, -8, '#a6b58b', 2); pixel(table, 48, -5, '#a6b58b', 2)

  // cat bed with stitching and a tiny cushion
  if (state.selected.includes('catbed')) {
    const pos = itemPosition(state, 'catbed', { x: 78, y: 145 })
    const bed = group(furniture, pos.x, pos.y, 'catbed', true)
    rect(bed, 0, 3, 55, 13, '#c8898b', '#9a656d', 6); rect(bed, 6, 5, 43, 9, '#edc3b3', '#d49a93', 5)
    for (let x = 8; x < 48; x += 8) pixel(bed, x, 4, '#f6ddd0', 2)
    hitRegion(bed, 0, 0, 55, 17); bed.on('dragend', () => callbacks.onMove('catbed', bed.x(), bed.y()))
  }
  drawCat(furniture, callbacks)

  // purchased window decoration paints a delicate second inner frame
  if (state.selected.includes('window')) {
    const pos = itemPosition(state, 'window', { x: 41, y: 20 })
    const glass = group(windowLayer, pos.x, pos.y, 'window-decoration', true)
    rect(glass, 5, -3, 109, 5, '#b5c8c3', '#748a83', 1); rect(glass, 5, 74, 109, 5, '#b5c8c3', '#748a83', 1)
    rect(glass, -2, 4, 5, 67, '#b5c8c3', '#748a83', 1); rect(glass, 114, 4, 5, 67, '#b5c8c3', '#748a83', 1)
    hitRegion(glass, -2, -3, 121, 82); glass.on('dragend', () => callbacks.onMove('window', glass.x(), glass.y()))
  }
  // extra owned plant is a separate draggable sprite; the original plant grows in place
  if (state.selected.includes('plant')) { const pos = itemPosition(state, 'plant', { x: 390, y: 147 }); drawPlant(furniture, state, pos.x, pos.y, true, callbacks) }
  if (state.selected.includes('bookshelf')) { const pos = itemPosition(state, 'bookshelf', { x: 407, y: 111 }); drawBookcase(furniture, pos.x, pos.y, true, callbacks, 'bookshelf', state.upgrades.bookshelf ?? 0) }

  const radio = group(foreground, 350, 90, 'radio')
  rect(radio, 0, 0, 31, 20, '#8c5d49', '#694737', 3); rect(radio, 3, 3, 25, 11, state.toggles.radio ? '#e5c78f' : '#a8876d', '#74543f', 2)
  rect(radio, 6, 5, 2, 2, '#6f604a'); rect(radio, 11, 5, 2, 2, '#6f604a'); rect(radio, 16, 5, 2, 2, '#6f604a'); rect(radio, 22, 5, 2, 2, '#6f604a')
  rect(radio, 8, 16, 15, 2, '#d2a271'); clickable(radio, 'radio', callbacks, { width: 31, height: 20 })

  // cushions and tiny scattered highlights bring back the handmade pixel feel
  for (const [x, y, color] of [[212, 93, '#f1d6b5'], [346, 97, '#e9c7a7'], [203, 133, '#b78368'], [274, 145, '#a97a62']] as const) pixel(foreground, x, y, color, 2)
  if (night && state.toggles.lamp !== false) { const wash = rect(foreground, 0, 0, W, H, '#f1ca76'); wash.opacity(0.12) }
  if (state.toggles.radio) {
    const note = new Konva.Text({ x: 345, y: 78, text: '♪', fontFamily: 'sans-serif', fontSize: 10, fill: '#8d8069', listening: false }); foreground.add(note)
  }

  // Convert the fixed pixel-art coordinate system to the responsive room frame.
  const fit = () => {
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight)
    stage.width(width); stage.height(height); stage.scale({ x: width / W, y: height / H }); stage.draw()
  }
  fit()
  activeObserver = new ResizeObserver(fit); activeObserver.observe(container)
  activeStage = stage
  return stage
}
