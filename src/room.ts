import type { Progress } from './model'

export function drawRoom(canvas: HTMLCanvasElement | null, state: Progress) {
  if (!canvas) return
  const ctx = canvas.getContext('2d'); if (!ctx) return
  const w = 480, h = 190, scale = 2
  ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.save(); ctx.scale(scale, scale)
  const hour = (new Date().getHours() + state.dayOffset * 6 + 24) % 24
  const night = hour < 6 || hour > 19
  const sky = ctx.createLinearGradient(0, 0, 0, 104)
  sky.addColorStop(0, night ? '#515b82' : hour > 16 ? '#d49b87' : '#9dc5c3'); sky.addColorStop(1, night ? '#8d7e9d' : '#f0ccad')
  ctx.fillStyle = sky; ctx.fillRect(48, 19, 100, 65); ctx.fillStyle = '#eee9df'; ctx.fillRect(43, 14, 5, 75); ctx.fillRect(148, 14, 5, 75); ctx.fillRect(43, 14, 110, 5); ctx.fillRect(43, 84, 110, 5); ctx.fillRect(94, 19, 5, 65); ctx.fillRect(48, 48, 100, 4)
  if (state.toggles.curtains !== false) { ctx.fillStyle = '#c47d71'; ctx.fillRect(45, 18, 13, 66); ctx.fillRect(137, 18, 13, 66); ctx.fillStyle = '#d99983'; ctx.fillRect(47, 20, 3, 59); ctx.fillRect(141, 20, 3, 59) }
  ctx.fillStyle = night ? '#f1daaa' : '#ffe4a7'; ctx.beginPath(); ctx.arc(night ? 122 : 69, 35, 8, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = night ? '#e4e5f3' : '#d7e3d7'; for (const [x, y] of [[73, 33], [109, 25], [128, 47], [81, 63], [119, 69]]) { ctx.fillRect(x, y, 2, 2); ctx.fillRect(x + 4, y + 3, 1, 1) }
  if (state.weather !== 'clear') { ctx.fillStyle = '#dce6e6'; ctx.globalAlpha = .7; for (let i = 0; i < 20; i++) { const x = 49 + i * 5, y = 22 + (i * 17 % 54); if (state.weather === 'snow') { ctx.fillRect(x, y, 2, 2) } else { ctx.fillRect(x, y, 1, 5) } } ctx.globalAlpha = 1 }
  ctx.fillStyle = '#e2c6a7'; ctx.fillRect(0, 89, w, h - 89); ctx.fillStyle = '#f0d5b8'; ctx.fillRect(0, 83, w, 8); ctx.fillStyle = '#d4ad8f'; ctx.fillRect(0, 94, w, 3)
  ctx.fillStyle = '#d5a486'; ctx.fillRect(0, 0, w, 18); ctx.fillStyle = '#bb816a'; ctx.fillRect(0, 15, w, 4); for (let i = 0; i < 20; i++) { ctx.fillStyle = i % 2 ? '#cc9678' : '#d9a88b'; ctx.fillRect(i * 25, 0, 18, 16) }
  // sofa
  ctx.fillStyle = '#aa7768'; ctx.fillRect(223, 91, 122, 49); ctx.fillRect(216, 99, 9, 38); ctx.fillRect(343, 99, 9, 38); ctx.fillStyle = '#c4927b'; ctx.fillRect(231, 94, 109, 27); ctx.fillStyle = '#d9ad90'; ctx.fillRect(241, 97, 29, 22); ctx.fillRect(275, 97, 29, 22); ctx.fillRect(309, 97, 25, 22); ctx.fillStyle = '#7c5950'; ctx.fillRect(226, 138, 7, 7); ctx.fillRect(336, 138, 7, 7)
  // floor lamp
  ctx.fillStyle = '#947354'; ctx.fillRect(395, 49, 3, 43); ctx.fillRect(388, 91, 18, 3); ctx.fillStyle = state.toggles.lamp === false ? '#ad8e70' : '#f4d999'; ctx.fillRect(385, 40, 23, 13); ctx.fillRect(390, 36, 13, 5); if (state.toggles.lamp !== false) { ctx.fillStyle = 'rgba(255,222,153,.08)'; ctx.beginPath(); ctx.moveTo(386, 50); ctx.lineTo(355, 95); ctx.lineTo(432, 95); ctx.fill() }
  // bookshelf
  ctx.fillStyle = '#9d6b4e'; ctx.fillRect(167, 43, 40, 49); ctx.fillStyle = '#e8c9a6'; ctx.fillRect(170, 47, 34, 3); ctx.fillRect(170, 63, 34, 3); ctx.fillRect(170, 79, 34, 3); const bookColors = ['#7d9181', '#d6ad74', '#a8756e', '#778a9b']; for (let r = 0; r < 3; r++) for (let b = 0; b < 4; b++) { ctx.fillStyle = bookColors[(r + b) % bookColors.length]; ctx.fillRect(172 + b * 7, 51 + r * 16, 5, 11); }
  // potted plant growing with sessions
  ctx.fillStyle = '#bc8062'; ctx.fillRect(52, 113, 17, 14); ctx.fillStyle = '#e3aa7e'; ctx.fillRect(49, 110, 23, 4); const height = Math.min(33, 12 + state.plantGrowth * 2); ctx.fillStyle = '#67866a'; ctx.fillRect(60, 110 - height, 2, height); ctx.fillRect(53, 88 - height / 2, 9, 6); ctx.fillRect(62, 76 - height / 2, 10, 7); ctx.fillRect(61, 91 - height / 2, 8, 6)
  // table + cup
  ctx.fillStyle = '#b77d5e'; ctx.fillRect(362, 117, 67, 5); ctx.fillRect(367, 122, 4, 19); ctx.fillRect(419, 122, 4, 19); ctx.fillStyle = '#f3e4c9'; ctx.fillRect(378, 107, 12, 10); ctx.fillStyle = '#bd8a6e'; ctx.fillRect(390, 109, 3, 5)
  // cat
  ctx.fillStyle = '#d5a879'; ctx.fillRect(91, 133, 31, 18); ctx.fillRect(94, 125, 22, 14); ctx.fillRect(95, 120, 7, 7); ctx.fillRect(109, 120, 7, 7); ctx.fillStyle = '#f2d5ad'; ctx.fillRect(100, 131, 2, 2); ctx.fillRect(111, 131, 2, 2); ctx.fillStyle = '#91695c'; ctx.fillRect(105, 135, 3, 2); ctx.fillStyle = '#d5a879'; ctx.fillRect(117, 136, 8, 3); ctx.fillRect(124, 132, 2, 5)
  // light halo & rug
  ctx.fillStyle = '#c8916f'; ctx.fillRect(176, 153, 171, 7); ctx.fillRect(187, 160, 149, 4); ctx.fillStyle = '#e3b995'; ctx.fillRect(185, 155, 154, 3); ctx.fillStyle = '#9da77d'; ctx.fillRect(160, 174, 103, 3); ctx.fillStyle = '#bd927a'; ctx.fillRect(270, 174, 44, 3)
  ctx.fillStyle = '#a9755b'; ctx.fillRect(359, 100, 26, 16); ctx.fillStyle = state.toggles.radio ? '#d8b977' : '#9a7a62'; ctx.fillRect(362, 103, 20, 8); ctx.fillStyle = state.toggles.radio ? '#8f6c5d' : '#725d51'; ctx.fillRect(366, 106, 2, 2); ctx.fillRect(373, 106, 2, 2)
  if (state.owned.includes('fireplace')) { ctx.fillStyle = '#8b5b4d'; ctx.fillRect(436, 81, 31, 50); ctx.fillStyle = '#e9c79e'; ctx.fillRect(441, 87, 21, 40); ctx.fillStyle = state.toggles.fireplace ? '#f0a257' : '#6d6259'; ctx.fillRect(446, 111, 11, 14); if (state.toggles.fireplace) { ctx.fillStyle = '#ffe0a1'; ctx.fillRect(450, 105, 3, 8) } }
  if (state.selected.includes('window')) { ctx.fillStyle = '#a8c7c6'; ctx.fillRect(57, 26, 83, 55); ctx.globalAlpha = .22; ctx.fillStyle = '#fff'; ctx.fillRect(57, 26, 83, 55); ctx.globalAlpha = 1 }
  if (state.selected.includes('catbed')) { ctx.fillStyle = '#d9aeb2'; ctx.fillRect(79, 145, 49, 9); ctx.fillRect(83, 143, 41, 2) }
  if (state.room === 'kitchen') { ctx.fillStyle = '#e4d5bd'; ctx.fillRect(428, 34, 36, 51); ctx.fillStyle = '#b5c4bb'; ctx.fillRect(433, 39, 26, 21); ctx.fillStyle = '#ae8065'; ctx.fillRect(432, 66, 28, 4); ctx.fillStyle = '#f0dfc7'; ctx.fillRect(434, 71, 24, 11); ctx.fillStyle = '#9b755d'; ctx.fillRect(448, 74, 2, 3) }
  if (state.room === 'library') { ctx.fillStyle = '#8f6049'; ctx.fillRect(415, 34, 49, 57); ctx.fillStyle = '#e5c9a8'; for (let y = 39; y < 86; y += 15) ctx.fillRect(419, y, 41, 3); for (let y = 42; y < 82; y += 15) for (let b = 0; b < 5; b++) { ctx.fillStyle = bookColors[(b + y) % bookColors.length]; ctx.fillRect(420 + b * 7, y, 5, 11) } }
  if (state.room === 'balcony') { ctx.fillStyle = '#789092'; ctx.fillRect(42, 91, 109, 3); ctx.fillRect(46, 93, 3, 18); ctx.fillRect(145, 93, 3, 18); ctx.fillStyle = '#b0c8bb'; ctx.fillRect(50, 101, 90, 2); ctx.fillStyle = '#e7d1ae'; ctx.fillRect(52, 104, 2, 10); ctx.fillRect(136, 104, 2, 10) }
  if (state.room === 'studio') { ctx.fillStyle = '#a7755a'; ctx.fillRect(419, 45, 4, 50); ctx.fillRect(448, 45, 4, 50); ctx.fillRect(414, 44, 44, 4); ctx.fillStyle = '#e8d4ad'; ctx.fillRect(423, 50, 25, 31); ctx.fillStyle = '#89a388'; ctx.fillRect(427, 67, 7, 8); ctx.fillStyle = '#d6a377'; ctx.fillRect(438, 57, 6, 7) }
  ctx.restore()
}
