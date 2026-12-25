import './style.css'
import { initialProgress, settleSession, weekStats, portableProgress, isRoomUnlocked, SHOP, ROOMS, ACHIEVEMENTS, type Outcome, type Progress, type Task } from './model'
import { loadProgress, saveProgress, saveAudio, loadAudio, deleteAudio } from './storage'
import { drawRoom } from './room'

let state = initialProgress()
let activeTab = 'room'
let intention = ''
let focusedTaskId: string | undefined
let distractionDraft = ''
let resumeAfterDistraction = false
let timerHandle = 0
let lastTick = Date.now()
let audioContext: AudioContext | undefined
const musicPlayer = new Audio()
let currentObjectUrl: string | undefined

const root = document.querySelector<HTMLDivElement>('#app')!
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const duration = (ms: number) => `${String(Math.floor(Math.max(0, ms) / 60_000)).padStart(2, '0')}:${String(Math.floor(Math.max(0, ms) % 60_000 / 1000)).padStart(2, '0')}`
const persist = () => { void saveProgress(state) }
const toast = (message: string) => { const el = document.querySelector<HTMLElement>('#toast'); if (!el) return; el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2400) }

function beep() {
  if (state.music.soundVolume <= 0) return
  try {
    audioContext ??= new AudioContext()
    const oscillator = audioContext.createOscillator(), gain = audioContext.createGain()
    oscillator.frequency.value = 660; oscillator.type = 'sine'; gain.gain.setValueAtTime(.11 * state.music.soundVolume, audioContext.currentTime)
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .65)
    oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + .7)
  } catch { /* sound is optional when the browser blocks audio */ }
}
function notify(title: string, body: string) {
  beep()
  if (Notification.permission === 'granted') new Notification(title, { body, icon: './favicon.svg' })
}
async function playMusicTrack(trackId?: string) {
  const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId)
  const track = state.music.tracks.find(item => item.id === (trackId ?? state.music.currentTrackId ?? playlist?.trackIds[0]))
  if (!track) { toast('В этом плейлисте пока нет треков'); return }
  if (currentObjectUrl) { URL.revokeObjectURL(currentObjectUrl); currentObjectUrl = undefined }
  let source = track.url
  if (track.kind === 'upload') { const blob = await loadAudio(track.id); if (!blob) { toast('Не удалось открыть этот файл'); return }; source = currentObjectUrl = URL.createObjectURL(blob) }
  if (!source) return
  state.music.currentTrackId = track.id; musicPlayer.src = source; musicPlayer.volume = state.music.musicVolume
  try { await musicPlayer.play(); persist(); render() } catch { toast('Нажми «Слушать», чтобы включить звук') }
}
function playNextTrack() {
  const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId)
  if (!playlist?.trackIds.length) { musicPlayer.pause(); return }
  const index = playlist.trackIds.indexOf(state.music.currentTrackId ?? '')
  if (index < playlist.trackIds.length - 1) void playMusicTrack(playlist.trackIds[index + 1])
  else if (state.music.repeat) void playMusicTrack(playlist.trackIds[0])
  else { musicPlayer.pause(); render() }
}
musicPlayer.addEventListener('ended', playNextTrack)
function minutesForPhase() { return state.phase === 'focus' ? state.focusMinutes : state.breakMinutes }
function startTimer() {
  if (state.phase === 'focus' && !intention.trim()) { toast('Сначала запиши своё намерение'); document.querySelector<HTMLInputElement>('#intention')?.focus(); return }
  if (audioContext?.state === 'suspended') void audioContext.resume()
  state.running = true; lastTick = Date.now(); persist(); updateTimerControls()
}
function stopTimer() { state.running = false; persist(); updateTimerControls() }
function updateTimerControls() {
  const button = document.querySelector<HTMLButtonElement>('#timer-toggle')
  const label = document.querySelector<HTMLElement>('#timer-value')
  const status = document.querySelector<HTMLElement>('#timer-status')
  if (button) { button.textContent = state.running ? 'Ⅱ  Пауза' : state.remainingMs < minutesForPhase() * 60_000 ? '▶  Продолжить' : '▶  Начать фокус'; button.classList.toggle('running', state.running) }
  if (label) label.textContent = duration(state.remainingMs)
  if (status) status.textContent = state.running ? 'ты в своём ритме' : 'готова, когда ты готова'
}
function finishPhase() {
  state.running = false
  if (state.phase === 'focus') {
    state.remainingMs = 0; notify('Фокус завершён ✨', 'Остановись на секунду и отметь, как всё прошло.')
    persist(); renderModal('reflection')
  } else {
    state.phase = 'focus'; state.remainingMs = state.focusMinutes * 60_000; notify('Перерыв окончен ☀️', 'Можно мягко вернуться к делу.'); persist(); render(); toast('Перерыв окончен — хорошее возвращение!')
  }
}
function tick() {
  if (!state.running) return
  const now = Date.now(); state.remainingMs = Math.max(0, state.remainingMs - (now - lastTick)); lastTick = now
  const value = document.querySelector<HTMLElement>('#timer-value'); if (value) value.textContent = duration(state.remainingMs)
  if (state.remainingMs <= 0) finishPhase()
}
function createTask(title: string) {
  if (!title.trim()) return
  state.tasks.unshift({ id: crypto.randomUUID(), title: title.trim(), done: false, steps: [] }); persist(); render()
}
function taskRow(task: Task) {
  return `<article class="task-row ${task.done ? 'completed' : ''} ${focusedTaskId === task.id ? 'is-focused' : ''}">
    <button class="check ${task.done ? 'checked' : ''}" data-action="task-done" data-id="${task.id}" aria-label="Отметить задачу">${task.done ? '✓' : ''}</button>
    <div class="task-copy"><button class="task-name" data-action="focus-task" data-id="${task.id}">${escapeHtml(task.title)}</button>
      ${task.steps.length ? `<div class="step-list">${task.steps.map(step => `<label class="step"><input type="checkbox" data-action="step-done" data-id="${task.id}" data-step="${step.id}" ${step.done ? 'checked' : ''}><span>${escapeHtml(step.title)}</span></label>`).join('')}</div>` : ''}</div>
    <button class="icon-button" data-action="add-step" data-id="${task.id}" title="Добавить шаг">＋</button>
  </article>`
}
function render() {
  const unfinished = state.tasks.filter(task => !task.done)
  root.innerHTML = `<main class="app-shell ${focusedTaskId ? 'focus-mode' : ''}">
    <header class="topbar"><a class="brand" href="#"><span class="brand-mark">⌂</span><span>cozyroom<small>ТВОЁ ТИХОЕ МЕСТО</small></span></a><div class="top-stats"><span>✦ ${state.xp} XP</span><span>◉ ${state.coins} монет</span><span>☼ ${state.streak} ${state.streak === 1 ? 'день' : 'дней'}</span></div><button class="avatar" title="Твой профиль">M</button></header>
    <div class="layout"><aside class="sidebar"><div class="sidebar-label">ТВОЁ ПРОСТРАНСТВО</div>
      ${[['room','⌂','Моя комната'],['tasks','☷','Мои задачи'],['stats','◷','Статистика'],['shop','✿','Магазин'],['music','♫','Музыка']].map(([id, icon, label]) => `<button class="nav-item ${activeTab === id ? 'active' : ''}" data-tab="${id}"><span>${icon}</span>${label}${id === 'tasks' && unfinished.length ? `<i>${unfinished.length}</i>` : ''}</button>`).join('')}
      <div class="sidebar-bottom"><div class="tiny-label">СЕГОДНЯ</div><div class="quest-card"><span class="quest-icon">☕</span><b>Маленькие шаги</b><p>Проведи одну фокус-сессию</p><div class="quest-progress"><span style="width:${state.sessions.some(s => s.date === new Date().toISOString().slice(0,10)) ? '100%' : '0%'}"></span></div><small>${state.sessions.some(s => s.date === new Date().toISOString().slice(0,10)) ? '1' : '0'} / 1 сессия</small></div><button class="utility" data-action="export">↥ Экспорт прогресса</button><label class="utility import-label">↧ Импорт прогресса<input type="file" id="import-file" accept="application/json" hidden></label></div>
    </aside>
    <section class="content">${activeTab === 'room' ? roomView() : activeTab === 'tasks' ? tasksView() : activeTab === 'stats' ? statsView() : activeTab === 'shop' ? shopView() : musicView()}</section>
    </div><div id="toast" class="toast" role="status"></div><div id="modal-root"></div>
  </main>`
  const canvas = document.querySelector<HTMLDivElement>('#room-canvas')
  drawRoom(canvas, state, {
    onToggle: action => {
      if (action === 'cat') { toast('Мур! Котик довольно щурится 🐾'); return }
      if (action === 'window') { state.weather = state.weather === 'clear' ? 'rain' : state.weather === 'rain' ? 'snow' : 'clear' }
      else state.toggles[action] = !(state.toggles[action] ?? true)
      persist(); render()
    },
    onMove: (item, x, y) => { state.itemPositions[item] = { x, y }; persist() },
  })
  updateTimerControls()
}
function roomView() {
  const unfinished = state.tasks.filter(task => !task.done), completed = state.tasks.filter(task => task.done)
  const sceneTime = new Date().getHours()
  const currentRoom = ROOMS.find(room => room.id === state.room)?.name ?? 'Гостиная'
  return `<div class="welcome-row"><div><div class="eyebrow">${sceneTime < 12 ? 'ДОБРОЕ УТРО' : sceneTime < 18 ? 'ХОРОШИЙ ДЕНЬ' : 'ТИХИЙ ВЕЧЕР'}</div><h1>Привет, ты дома <span>☁</span></h1><p class="subhead">Рада, что ты здесь. Давай сделаем один маленький шаг.</p></div><button class="soft-button" data-action="focus-mode">⛶ Только одна задача</button></div>
    <div class="room-frame"><div id="room-canvas" role="img" aria-label="Пиксельная уютная комната. Предметы можно перетаскивать."></div><div class="room-tag"><span class="live-dot"></span>${currentRoom.toLocaleUpperCase('ru')} <span>·</span> ${state.weather === 'clear' ? 'ясно за окном' : state.weather === 'rain' ? 'дождь за окном' : 'снег за окном'}</div><div class="room-actions"><button data-action="pet" title="Погладить кота">🐾</button><button data-action="weather" title="Сменить погоду">☂</button><button data-action="time" title="Сменить время суток">☾</button></div></div>
    <div class="focus-grid"><section class="timer-card"><div class="card-head"><div><div class="eyebrow">${state.phase === 'focus' ? 'ВРЕМЯ ДЛЯ СЕБЯ' : 'НЕБОЛЬШОЙ ПЕРЕРЫВ'}</div><h2>${state.phase === 'focus' ? 'Тихий фокус' : 'Выдохни немного'}</h2></div><button class="timer-settings" data-action="settings" aria-label="Настройки таймера">⚙</button></div>
      <div class="timer-display"><svg viewBox="0 0 160 160" class="timer-ring"><circle cx="80" cy="80" r="69"/><circle class="ring-progress" cx="80" cy="80" r="69" style="stroke-dashoffset:${433 * (1 - state.remainingMs / (minutesForPhase() * 60_000))}"/></svg><div class="timer-center"><strong id="timer-value">${duration(state.remainingMs)}</strong><span id="timer-status">${state.running ? 'ты в своём ритме' : 'готова, когда ты готова'}</span></div></div>
      <div class="timer-controls"><button id="timer-toggle" class="primary-button" data-action="toggle-timer">${state.running ? 'Ⅱ  Пауза' : '▶  Начать фокус'}</button><button class="distraction-button" data-action="distraction">♡ Отвлёкся</button></div>
      <div class="intent-wrap"><label for="intention">МОЁ НАМЕРЕНИЕ НА ЭТУ СЕССИЮ</label><input id="intention" maxlength="120" placeholder="Что хочется успеть?" value="${escapeHtml(intention)}"></div>
      <div class="timer-presets"><button data-action="preset" data-focus="25" data-break="5" class="${state.focusMinutes === 25 ? 'chosen' : ''}">25 / 5</button><button data-action="preset" data-focus="45" data-break="10" class="${state.focusMinutes === 45 ? 'chosen' : ''}">45 / 10</button><button data-action="preset" data-focus="50" data-break="10" class="${state.focusMinutes === 50 ? 'chosen' : ''}">50 / 10</button><button data-action="settings">Настроить</button></div>
      <div class="honest-note">☁ &nbsp;Уже работаешь? Просто продолжай. <b>Переключения между приложениями не считаются отвлечением.</b></div></section>
      <section class="tasks-card"><div class="card-head"><div><div class="eyebrow">ПО ОДНОМУ ШАГУ</div><h2>Мои задачи <span class="count-pill">${unfinished.length}</span></h2></div><button class="text-link" data-tab="tasks">Все задачи ↗</button></div><form id="task-form" class="add-task"><span>＋</span><input name="title" maxlength="100" placeholder="Добавить задачу…" autocomplete="off"><button aria-label="Добавить задачу">↵</button></form><div class="task-list">${unfinished.slice(0, 4).map(taskRow).join('') || '<div class="empty-tasks"><span>☀</span><p>Здесь появятся твои задачи</p><small>Начни с чего-нибудь небольшого</small></div>'}${completed.length ? `<div class="completed-caption">ЗАВЕРШЕНО · ${completed.length}</div>${completed.slice(0, 2).map(taskRow).join('')}` : ''}</div><button class="add-more" data-tab="tasks">＋ &nbsp;Добавить задачу</button></section></div>
    <footer class="home-footer"><span>Уют растёт вместе с тобой</span><span>☘ &nbsp;Один шаг за раз</span></footer>`
}
function tasksView() { return `<div class="page-heading"><div class="eyebrow">ТВОЙ СПОКОЙНЫЙ СПИСОК</div><h1>Мои задачи <span class="heading-spark">✧</span></h1><p class="subhead">Большие дела становятся легче, когда разбиты на шаги.</p></div><section class="page-card"><form id="task-form" class="add-task"><span>＋</span><input name="title" maxlength="100" placeholder="Что хочется сделать?" autocomplete="off"><button aria-label="Добавить задачу">↵</button></form><div class="task-list all-tasks">${state.tasks.filter(t => !t.done).map(taskRow).join('') || '<div class="empty-tasks"><span>☀</span><p>Пока здесь тихо</p><small>Добавь одну маленькую задачу</small></div>'}${state.tasks.some(t => t.done) ? `<div class="completed-caption">ГОТОВО · ${state.tasks.filter(t => t.done).length}</div>${state.tasks.filter(t => t.done).map(taskRow).join('')}` : ''}</div></section>` }
function statsView() { const days = weekStats(state); const max = Math.max(1, ...days.map(d => d.minutes)); const total = days.reduce((sum, d) => sum + d.minutes, 0), sessionsThisWeek = days.reduce((sum, day) => sum + day.sessions, 0); return `<div class="page-heading"><div class="eyebrow">БЕЗ СПЕШКИ, В ТВОЁМ РИТМЕ</div><h1>Твоя неделя <span class="heading-spark">✧</span></h1><p class="subhead">Каждая сессия — уже маленькая победа.</p></div><div class="stats-grid"><div class="stat-card"><span class="stat-icon">◷</span><b>${Math.round(total / 60 * 10) / 10}<small> ч</small></b><span>время в фокусе</span></div><div class="stat-card"><span class="stat-icon">✿</span><b>${sessionsThisWeek}</b><span>сессий за неделю</span></div><div class="stat-card"><span class="stat-icon">☼</span><b>${state.streak}</b><span>дней в ритме</span></div></div><section class="page-card chart-card"><h2>Последние 7 дней</h2><div class="chart">${days.map(day => `<div class="chart-day"><span class="chart-value">${day.minutes ? `${day.minutes}м` : ''}</span><div class="bar-track"><span class="bar" style="height:${Math.max(day.minutes ? 8 : 0, day.minutes / max * 100)}%"></span></div><small>${['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'][new Date(`${day.date}T12:00:00`).getDay() === 0 ? 6 : new Date(`${day.date}T12:00:00`).getDay() - 1]}</small></div>`).join('')}</div></section><section class="page-card achievements"><h2>Тихие достижения</h2><p>Они появляются сами, без дедлайнов.</p><div class="achievement-grid">${ACHIEVEMENTS.map(item => `<article class="achievement ${item.unlocked(state) ? 'unlocked' : ''}"><span>${item.icon}</span><div><b>${item.title}</b><small>${item.unlocked(state) ? 'Получено' : item.note}</small></div></article>`).join('')}</div></section>` }
function shopIllustration(id: string) {
  const common = 'fill="none" stroke="#785a4b" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'
  const art: Record<string, string> = {
    rug: `<rect x="12" y="21" width="72" height="42" rx="9" fill="#b97f68" stroke="#785a4b" stroke-width="2"/><rect x="17" y="26" width="62" height="32" rx="6" fill="#e6bf9e" stroke="#ce987a" stroke-width="2"/><path d="M27 42h8m8 0h8m8 0h8" stroke="#b97970" stroke-width="3" stroke-linecap="round"/><path d="M20 18v5m12-5v3m12-3v3m12-3v3m12-3v3m12-3v5" stroke="#dfb18c" stroke-width="3"/>`,
    plant: `<path d="M46 48V21" stroke="#597650" stroke-width="4" stroke-linecap="round"/><path d="M45 31c-18 2-24-7-20-15 12-2 20 4 20 15Zm3-5c3-16 14-21 23-17 0 12-8 20-23 17Zm-3 16c-14-3-22 3-20 12 11 5 20 0 20-12Zm4-3c14-7 23-3 24 7-8 9-20 6-24-7Z" fill="#7f9a70" stroke="#597650" stroke-width="2"/><path d="M30 49h34l-5 23H35z" fill="#bc8062" stroke="#785a4b" stroke-width="2"/><path d="M34 53h26" stroke="#e0ad87" stroke-width="3"/>`,
    bookshelf: `<rect x="22" y="10" width="52" height="63" rx="3" fill="#a36e50" stroke="#785a4b" stroke-width="3"/><path d="M25 31h46M25 51h46" stroke="#6f4939" stroke-width="4"/><path d="M29 16h7v12h-7zm11-2h8v14h-8zm12 4h7v10h-7zm12-2h5v12h-5zM29 36h8v13h-8zm12 2h6v11h-6zm11-3h8v14h-8zm12 1h5v13h-5z" fill="#d7ad70" stroke="#785a4b" stroke-width="1"/><path d="M29 56h6v14h-6zm10-1h8v15h-8zm12 3h7v12h-7zm11-2h6v14h-6z" fill="#789078" stroke="#785a4b" stroke-width="1"/>`,
    window: `<rect x="14" y="12" width="68" height="58" rx="3" fill="#8fb9b5" stroke="#785a4b" stroke-width="4"/><path d="M18 45h60M47 16v50" stroke="#f3e6d2" stroke-width="5"/><circle cx="65" cy="28" r="8" fill="#f3d58f"/><path d="M16 11h64" stroke="#a87661" stroke-width="5"/><path d="M16 16h10v49H16zm54 0h10v49H70z" fill="#c27d78"/>`,
    catbed: `<ellipse cx="48" cy="57" rx="34" ry="13" fill="#c98283" stroke="#785a4b" stroke-width="3"/><ellipse cx="48" cy="55" rx="26" ry="8" fill="#efd0bd" stroke="#d9a5a0" stroke-width="2"/><path d="M34 47c0-14 8-22 18-22 10 0 17 8 17 20v7H34z" fill="#d6a477" stroke="#785a4b" stroke-width="2"/><path d="m37 31-2-11 12 8m16 3 8-10 1 15" fill="#d6a477" stroke="#785a4b" stroke-width="2"/><path d="M46 42h2m10 0h2m-8 5 3 2-3 2" stroke="#65594a" stroke-width="2" stroke-linecap="round"/>`,
    fireplace: `<rect x="19" y="14" width="58" height="58" rx="4" fill="#a86c56" stroke="#785a4b" stroke-width="3"/><rect x="27" y="21" width="42" height="43" rx="2" fill="#e2bd94" stroke="#8f624d" stroke-width="2"/><path d="M33 59V44h30v15" fill="#58483f" stroke="#785a4b" stroke-width="2"/><path d="M42 57c-7-9 3-12 5-22 8 8 10 13 7 22 9-5 9-12 9-12 7 12-1 18-10 18-7 0-12-2-11-6Z" fill="#ef9a55" stroke="#c96f48" stroke-width="2"/><path d="M46 59c-3-5 2-8 4-12 5 6 6 9 3 13" fill="#f7d58a"/>`,
  }
  return `<svg viewBox="0 0 96 80" aria-hidden="true" focusable="false" ${common}>${art[id] ?? '<circle cx="48" cy="40" r="20" fill="#d9c6ae"/>'}</svg>`
}
function shopView() { return `<div class="page-heading"><div class="eyebrow">МАЛЕНЬКИЕ РАДОСТИ ДЛЯ ДОМА</div><h1>Магазин <span class="heading-spark">✧</span></h1><p class="subhead">Монетки за твои усилия превращаются в уют.</p></div><div class="shop-balance">◉ &nbsp;У тебя <b>${state.coins} монет</b></div><div class="shop-grid">${SHOP.map(item => { const owned = state.owned.includes(item.id), level = state.upgrades?.[item.id] ?? 0; return `<article class="shop-item"><div class="item-art" style="--item-color:${item.color}">${shopIllustration(item.id)}<span>${item.kind}</span></div><div class="item-info"><b>${item.name}${level ? ` · Ур. ${level + 1}` : ''}</b><small>${item.kind}</small><button data-action="buy" data-id="${item.id}" ${owned || state.coins < item.price ? 'disabled' : ''}>${owned ? '✓ Есть у тебя' : `◉ ${item.price}`}</button>${owned ? `<button class="place-link" data-action="place" data-id="${item.id}">${state.selected.includes(item.id) ? 'Убрать из комнаты' : 'Поставить в комнату'}</button><button class="place-link" data-action="upgrade" data-id="${item.id}" ${state.coins < 10 || level >= 3 ? 'disabled' : ''}>${level >= 3 ? 'Максимальный уровень' : `Улучшить · ◉ 10`}</button>` : ''}</div></article>` }).join('')}</div><section class="room-unlocks"><h2>Комнаты</h2><div class="room-cards">${ROOMS.map(room => `<button class="room-card ${state.room === room.id ? 'current' : ''}" data-action="room" data-id="${room.id}" ${!isRoomUnlocked(state.level, room.id) ? 'disabled' : ''}><span>${room.icon}</span><b>${room.name}</b><small>${state.room === room.id ? 'Сейчас здесь' : !isRoomUnlocked(state.level, room.id) ? `Откроется на уровне ${room.unlock + 1}` : 'Зайти в комнату'}</small></button>`).join('')}</div></section>` }
function musicView() {
  const active = state.music.playlists.find(item => item.id === state.music.activePlaylistId) ?? state.music.playlists[0]
  const tracks = active?.trackIds.map(id => state.music.tracks.find(track => track.id === id)).filter(track => track !== undefined) ?? []
  const current = state.music.tracks.find(track => track.id === state.music.currentTrackId)
  return `<div class="page-heading"><div class="eyebrow">МЯГКИЕ ЗВУКИ ДЛЯ ТВОЕГО НАСТРОЕНИЯ</div><h1>Музыка <span class="heading-spark">✧</span></h1><p class="subhead">Готовые CC0 плейлисты и твои файлы — всё хранится локально.</p></div><section class="music-card"><div class="music-cover">♫<span>${active?.name.toLocaleUpperCase() ?? 'COZY'}</span></div><div class="music-details"><div class="eyebrow">${active?.builtin ? 'CC0 · ВСТРОЕННЫЙ ПЛЕЙЛИСТ' : 'ТВОЙ ПЛЕЙЛИСТ'}</div><h2>${active?.name ?? 'Музыка'}</h2><p>${current ? `Сейчас играет: ${escapeHtml(current.title)}` : 'Выбери трек и устройся поудобнее.'}</p><div class="music-controls"><button class="primary-button" data-action="music">${musicPlayer.paused ? '▶  Слушать' : 'Ⅱ  Пауза'}</button><button class="soft-button" data-action="next-track">Следующий ↗</button><button class="soft-button ${state.music.repeat ? 'repeat-on' : ''}" data-action="repeat">↻ Повтор</button></div></div></section>
    <section class="playlist-bar">${state.music.playlists.map(playlist => `<button class="playlist-pill ${playlist.id === active?.id ? 'active' : ''}" data-action="select-playlist" data-id="${playlist.id}">${escapeHtml(playlist.name)}</button>`).join('')}<button class="playlist-add" data-action="new-playlist">＋ Свой плейлист</button></section>
    <section class="page-card library-card"><div class="library-head"><div><h2>Треки</h2><small>${tracks.length} в этом плейлисте</small></div><div>${active && !active.builtin ? `<button class="text-link" data-action="rename-playlist">Переименовать</button><button class="text-link danger-link" data-action="delete-playlist">Удалить</button>` : ''}</div></div>
    <div class="track-list">${tracks.map((track, index) => `<article class="track-row ${track.id === current?.id && !musicPlayer.paused ? 'playing' : ''}"><button class="track-play" data-action="play-track" data-id="${track.id}">${track.id === current?.id && !musicPlayer.paused ? 'Ⅱ' : '▶'}</button><div class="track-copy"><b>${escapeHtml(track.title)}</b><small>${track.kind === 'builtin' ? escapeHtml(track.source ?? 'CC0') : 'Только в этом браузере'}</small></div><button class="track-order" data-action="move-track" data-id="${track.id}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>↑</button><button class="track-order" data-action="move-track" data-id="${track.id}" data-dir="1" ${index === tracks.length - 1 ? 'disabled' : ''}>↓</button><button class="track-remove" data-action="remove-track" data-id="${track.id}" title="Убрать из плейлиста">×</button>${track.kind === 'upload' ? `<button class="track-delete" data-action="delete-track" data-id="${track.id}" title="Удалить файл">⌫</button>` : ''}</article>`).join('') || '<div class="empty-tasks"><span>♫</span><p>Добавь первый трек в плейлист</p></div>'}</div>
    ${state.music.tracks.filter(track => !active?.trackIds.includes(track.id)).length ? `<div class="other-tracks"><b>Добавить из медиатеки</b>${state.music.tracks.filter(track => !active?.trackIds.includes(track.id)).map(track => `<button data-action="add-to-playlist" data-id="${track.id}">＋ ${escapeHtml(track.title)}</button>`).join('')}</div>` : ''}
    <div class="track-add"><label class="soft-button upload-button">↥ Добавить аудиофайлы<input type="file" id="audio-upload" accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a" multiple hidden></label><span>MP3 · WAV · OGG · M4A</span></div></section>
    <section class="volume-panel"><label>♫ Музыка <input type="range" data-action="music-volume" min="0" max="100" value="${Math.round(state.music.musicVolume * 100)}"></label><label>♩ Сигналы таймера <input type="range" data-action="sound-volume" min="0" max="100" value="${Math.round(state.music.soundVolume * 100)}"></label></section>`
}

function renderModal(kind: 'reflection' | 'settings' | 'distraction' | 'feed') {
  const modal = document.querySelector<HTMLDivElement>('#modal-root'); if (!modal) return
  const content = kind === 'reflection' ? `<div class="modal-symbol">✿</div><div class="eyebrow">СЕССИЯ ЗАВЕРШЕНА</div><h2>Как всё прошло?</h2><p>Любой ответ подходит. Здесь нет правильного результата.</p><div class="outcome-grid"><button data-outcome="done"><span>☀</span><b>Сделал</b><small>Хорошо получилось</small></button><button data-outcome="partial"><span>🌱</span><b>Частично</b><small>Тоже движение вперёд</small></button><button data-outcome="distracted"><span>☁</span><b>Отвлёкся</b><small>Бывает. Продолжаем</small></button></div>`
    : kind === 'settings' ? `<div class="modal-symbol">◷</div><div class="eyebrow">НАСТРОЙ ПОД СЕБЯ</div><h2>Твой таймер</h2><p>Выбери удобную длину фокуса и передышки.</p><div class="setting-fields"><label>Фокус, минут<input id="focus-minutes" type="number" min="1" max="180" value="${state.focusMinutes}"></label><label>Перерыв, минут<input id="break-minutes" type="number" min="1" max="60" value="${state.breakMinutes}"></label></div><label class="setting-check"><input type="checkbox" id="notifications-check" ${Notification.permission === 'granted' ? 'checked' : ''}> Уведомлять, даже когда вкладка свернута</label><div class="modal-actions"><button class="soft-button" data-action="pip">⧉ Мини-таймер поверх окон</button><button class="primary-button" data-action="save-settings">Сохранить</button></div>`
    : kind === 'distraction' ? `<div class="modal-symbol">☁</div><div class="eyebrow">ОСТАВЬ МЫСЛЬ ЗДЕСЬ</div><h2>Что отвлекло?</h2><p>Запиши это и спокойно вернись к своему делу.</p><textarea id="distraction-thought" maxlength="240" placeholder="Запомнить, проверить, ответить…">${escapeHtml(distractionDraft)}</textarea><div class="modal-actions"><button class="soft-button" data-action="cancel-modal">Закрыть</button><button class="primary-button" data-action="save-thought">Записать и вернуться</button></div>`
    : `<div class="modal-symbol">♡</div><div class="eyebrow">КОШАЧИЙ МОМЕНТ</div><h2>Мур-мур!</h2><p>Котик довольно прищурился и уютно свернулся калачиком.</p><div class="modal-actions"><button class="soft-button" data-action="close-modal">Погладить ещё</button><button class="primary-button" data-action="feed">Покормить · 2 монеты</button></div>`
  modal.innerHTML = `<div class="modal-backdrop" data-action="cancel-modal"><section class="modal-card" role="dialog" aria-modal="true">${content}<button class="modal-close" data-action="cancel-modal" aria-label="Закрыть">×</button></section></div>`
}
function closeModal() { const modal = document.querySelector<HTMLElement>('#modal-root'); if (modal) modal.innerHTML = '' }
async function openPip() {
  type PipWindow = Window & { documentPictureInPicture?: { requestWindow(options: { width: number; height: number }): Promise<Window> } }
  const api = window as PipWindow
  if (!api.documentPictureInPicture) { toast('Мини-окно пока не поддерживается этим браузером'); return }
  try { const pip = await api.documentPictureInPicture.requestWindow({ width: 250, height: 150 }); pip.document.body.style.cssText = 'margin:0;background:#f8f3e9;font:16px system-ui;color:#58483f;display:grid;place-items:center;text-align:center'; pip.document.body.innerHTML = `<div style="padding:20px"><div style="font-size:11px;letter-spacing:2px;color:#977969">COZYROOM · ФОКУС</div><strong id="pip-time" style="display:block;font-size:42px;margin:8px 0">${duration(state.remainingMs)}</strong><small>${escapeHtml(intention || 'Твой тихий фокус')}</small></div>`; const sync = () => { const target = pip.document.querySelector('#pip-time'); if (target) target.textContent = duration(state.remainingMs) }; setInterval(sync, 500) } catch { toast('Не удалось открыть мини-окно') }
}
function handleAction(action: string, target: HTMLElement) {
  const id = target.dataset.id
  if (action === 'toggle-timer') { if (state.running) stopTimer(); else startTimer(); return }
  if (action === 'task-done' && id) { const task = state.tasks.find(t => t.id === id); if (task) { task.done = !task.done; if (task.done) { state.coins += 4; state.xp += 8; state.level = Math.floor(state.xp / 100) + 1; toast('Задача закрыта — +4 монеты ✨') } persist(); render() }; return }
  if (action === 'focus-task' && id) { focusedTaskId = focusedTaskId === id ? undefined : id; render(); return }
  if (action === 'add-step' && id) { const title = prompt('Какой маленький шаг поможет?'); if (title?.trim()) { state.tasks.find(t => t.id === id)?.steps.push({ id: crypto.randomUUID(), title: title.trim(), done: false }); persist(); render() }; return }
  if (action === 'step-done' && id) { const input = target as HTMLInputElement; const step = state.tasks.find(t => t.id === id)?.steps.find(s => s.id === input.dataset.step); if (step) step.done = input.checked; persist(); target.closest('.task-row')?.classList.toggle('has-progress'); return }
  if (action === 'focus-mode') { focusedTaskId = focusedTaskId ? undefined : state.tasks.find(t => !t.done)?.id ?? 'empty'; render(); return }
  if (action === 'settings') { renderModal('settings'); return }
  if (action === 'distraction') { resumeAfterDistraction = state.running; stopTimer(); renderModal('distraction'); return }
  if (action === 'cancel-modal' || action === 'close-modal') { closeModal(); return }
  if (action === 'save-thought') { const value = document.querySelector<HTMLTextAreaElement>('#distraction-thought')?.value.trim(); if (value) { state.distractions ??= []; state.distractions.push({ text: value, date: new Date().toISOString() }); toast('Мысль записана. Возвращайся мягко ☁') }; closeModal(); if (resumeAfterDistraction) { state.running = true; lastTick = Date.now(); resumeAfterDistraction = false; updateTimerControls() }; persist(); return }
  if (action === 'save-settings') { const focus = Number(document.querySelector<HTMLInputElement>('#focus-minutes')?.value), pause = Number(document.querySelector<HTMLInputElement>('#break-minutes')?.value); if (focus < 1 || focus > 180 || pause < 1 || pause > 60) { toast('Фокус 1–180 минут, перерыв 1–60'); return }; state.focusMinutes = focus; state.breakMinutes = pause; if (!state.running) state.remainingMs = (state.phase === 'focus' ? focus : pause) * 60_000; persist(); render(); if (document.querySelector<HTMLInputElement>('#notifications-check')?.checked && Notification.permission === 'default') void Notification.requestPermission(); return }
  if (action === 'pip') { void openPip(); return }
  if (action === 'preset') { state.focusMinutes = Number(target.dataset.focus); state.breakMinutes = Number(target.dataset.break); state.remainingMs = state.focusMinutes * 60_000; state.phase = 'focus'; persist(); render(); return }
  if (action === 'export') { const portable = portableProgress(state); const blob = new Blob([JSON.stringify({ app: 'cozyroom', version: 1, exportedAt: new Date().toISOString(), progress: portable }, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'cozyroom-progress.json'; link.click(); URL.revokeObjectURL(link.href); return }
  if (action === 'buy' && id) { const item = SHOP.find(entry => entry.id === id); if (item && !state.owned.includes(id) && state.coins >= item.price) { state.coins -= item.price; state.owned.push(id); state.selected.push(id); persist(); render(); toast(`${item.name} теперь дома!`) }; return }
  if (action === 'place' && id) { state.selected = state.selected.includes(id) ? state.selected.filter(item => item !== id) : [...state.selected, id]; persist(); render(); return }
  if (action === 'upgrade' && id) { const level = state.upgrades[id] ?? 0; if (state.coins >= 10 && level < 3) { state.coins -= 10; state.upgrades[id] = level + 1; state.xp += 5; state.level = Math.floor(state.xp / 100) + 1; persist(); render(); toast('Предмет стал ещё уютнее ✨') }; return }
  if (action === 'room' && id) { state.room = id; persist(); render(); toast(`Теперь ты в комнате «${ROOMS.find(r => r.id === id)?.name}»`); return }
  if (action === 'pet' || action === 'feed') { if (action === 'feed' && state.coins < 2) { toast('Нужно 2 монеты на угощение'); return } if (action === 'feed') { state.coins -= 2; persist(); toast('Котик получил угощение 🐟') }; renderModal('feed'); return }
  if (action === 'weather') { state.weather = state.weather === 'clear' ? 'rain' : state.weather === 'rain' ? 'snow' : 'clear'; persist(); render(); return }
  if (action === 'time') { state.dayOffset = (state.dayOffset + 1) % 4; render(); return }
  if (action === 'music') { if (musicPlayer.paused) void playMusicTrack(); else { musicPlayer.pause(); render() }; return }
  if (action === 'play-track' && id) { if (state.music.currentTrackId === id && !musicPlayer.paused) musicPlayer.pause(); else void playMusicTrack(id); persist(); render(); return }
  if (action === 'next-track') { playNextTrack(); return }
  if (action === 'repeat') { state.music.repeat = !state.music.repeat; persist(); render(); return }
  if (action === 'select-playlist' && id) { musicPlayer.pause(); state.music.activePlaylistId = id; state.music.currentTrackId = undefined; persist(); render(); return }
  if (action === 'new-playlist') { const name = prompt('Название нового плейлиста'); if (name?.trim()) { const playlist = { id: crypto.randomUUID(), name: name.trim().slice(0, 40), trackIds: [], builtin: false }; state.music.playlists.push(playlist); state.music.activePlaylistId = playlist.id; persist(); render() }; return }
  if (action === 'rename-playlist') { const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId); if (playlist) { const name = prompt('Новое название', playlist.name); if (name?.trim()) { playlist.name = name.trim().slice(0, 40); persist(); render() } }; return }
  if (action === 'delete-playlist') { const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId); if (playlist && !playlist.builtin && confirm(`Удалить плейлист «${playlist.name}»?`)) { musicPlayer.pause(); state.music.tracks.forEach(track => track.playlistIds = track.playlistIds.filter(playlistId => playlistId !== playlist.id)); state.music.playlists = state.music.playlists.filter(item => item.id !== playlist.id); state.music.activePlaylistId = state.music.playlists[0]?.id ?? ''; persist(); render() }; return }
  if (action === 'add-to-playlist' && id) { const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId), track = state.music.tracks.find(item => item.id === id); if (playlist && track && !playlist.trackIds.includes(id)) { playlist.trackIds.push(id); if (!track.playlistIds.includes(playlist.id)) track.playlistIds.push(playlist.id); persist(); render() }; return }
  if (action === 'remove-track' && id) { const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId), track = state.music.tracks.find(item => item.id === id); if (playlist) playlist.trackIds = playlist.trackIds.filter(item => item !== id); if (track) track.playlistIds = track.playlistIds.filter(item => item !== playlist?.id); if (state.music.currentTrackId === id) musicPlayer.pause(); persist(); render(); return }
  if (action === 'move-track' && id) { const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId); if (playlist) { const index = playlist.trackIds.indexOf(id), next = index + Number(target.dataset.dir); if (next >= 0 && next < playlist.trackIds.length) [playlist.trackIds[index], playlist.trackIds[next]] = [playlist.trackIds[next], playlist.trackIds[index]]; persist(); render() }; return }
  if (action === 'delete-track' && id) { const track = state.music.tracks.find(item => item.id === id); if (track?.kind === 'upload' && confirm(`Удалить файл «${track.title}» из браузера?`)) { void deleteAudio(id); state.music.tracks = state.music.tracks.filter(item => item.id !== id); state.music.playlists.forEach(playlist => playlist.trackIds = playlist.trackIds.filter(item => item !== id)); if (state.music.currentTrackId === id) { musicPlayer.pause(); state.music.currentTrackId = undefined }; persist(); render() }; return }
}

root.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action],[data-tab]'); if (!target) return
  if (target.dataset.tab) { activeTab = target.dataset.tab; if (target.dataset.tab !== 'room') focusedTaskId = undefined; render(); return }
  const action = target.dataset.action
  if (action === 'focus-mode') { handleAction(action, target); if (focusedTaskId) void document.documentElement.requestFullscreen?.().catch(() => toast('Полноэкранный режим недоступен')); else if (document.fullscreenElement) void document.exitFullscreen(); return }
  if (action === 'add-step' && target.dataset.id) { handleAction(action, target); return }
  if (action === 'toggle-timer') { if (state.phase === 'break' && !state.running) { startTimer(); return } if (!state.running && state.phase === 'focus' && state.remainingMs === 0) { state.phase = 'break'; state.remainingMs = state.breakMinutes * 60_000; render(); return } }
  if (target.dataset.outcome) { const outcome = target.dataset.outcome as Outcome; state = settleSession(state, outcome, intention, new Date(), focusedTaskId); intention = ''; if (Math.random() < .14) { const event = ['К тебе заглянул гость с тёплым чаем ☕', 'У двери ждёт маленькая посылка 📦', 'За окном пролетела падающая звезда ✨'][Math.floor(Math.random() * 3)]; state.coins += 2; setTimeout(() => toast(`${event} · +2 монеты`), 450) }; persist(); closeModal(); state.phase = 'break'; state.remainingMs = state.breakMinutes * 60_000; render(); toast(outcome === 'done' ? 'Сессия записана — +12 монет ✨' : 'Спасибо, что отметил(а). Ты молодец за сам факт попытки.'); return }
  handleAction(action ?? '', target)
})
root.addEventListener('submit', event => { const form = event.target as HTMLFormElement; if (form.id !== 'task-form') return; event.preventDefault(); const input = form.elements.namedItem('title') as HTMLInputElement; createTask(input.value) })
root.addEventListener('input', event => { const target = event.target as HTMLInputElement; if (target.id === 'intention') intention = target.value; if (target.id === 'distraction-thought') distractionDraft = target.value })
root.addEventListener('input', event => {
  const target = event.target as HTMLInputElement
  if (target.dataset.action === 'music-volume') { state.music.musicVolume = Number(target.value) / 100; musicPlayer.volume = state.music.musicVolume; persist() }
  if (target.dataset.action === 'sound-volume') { state.music.soundVolume = Number(target.value) / 100; persist() }
})
root.addEventListener('change', event => {
  const target = event.target as HTMLInputElement
  if (target.id === 'import-file' && target.files?.[0]) { const reader = new FileReader(); reader.onload = () => { try { const data = JSON.parse(String(reader.result)) as { progress?: Partial<Progress> }; if (!data.progress?.tasks || !Array.isArray(data.progress.sessions)) throw new Error('format'); state = { ...initialProgress(), ...data.progress, music: state.music, running: false }; persist(); render(); toast('Прогресс импортирован') } catch { toast('Файл прогресса не распознан') } }; reader.readAsText(target.files[0]) }
  if (target.id === 'audio-upload' && target.files?.length) {
    const playlist = state.music.playlists.find(item => item.id === state.music.activePlaylistId)
    void (async () => {
      for (const file of Array.from(target.files ?? [])) {
        const id = `upload-${crypto.randomUUID()}`
        try { await saveAudio(id, file); state.music.tracks.push({ id, title: file.name.replace(/\.[^.]+$/, ''), kind: 'upload', playlistIds: playlist ? [playlist.id] : [] }); if (playlist) playlist.trackIds.push(id) }
        catch { toast(`Не удалось сохранить ${file.name}`) }
      }
      persist(); render(); toast('Треки сохранены только в этом браузере')
    })()
  }
})
document.addEventListener('keydown', event => { if (event.key === 'Escape' && focusedTaskId) { focusedTaskId = undefined; render() } })

async function boot() {
  const loaded = await loadProgress(); state = { ...initialProgress(), ...loaded, music: loaded.music ?? initialProgress().music }; state.running = false
  if (state.remainingMs <= 0) state.remainingMs = (state.phase === 'focus' ? state.focusMinutes : state.breakMinutes) * 60_000
  render(); timerHandle = window.setInterval(tick, 250)
  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {})
    } else if (import.meta.env.DEV) {
      void navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.map(registration => registration.unregister())))
      void caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('cozyroom-')).map(key => caches.delete(key))))
    }
  }
}
void boot()
void timerHandle
