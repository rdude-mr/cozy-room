export type Outcome = 'done' | 'partial' | 'distracted'
export type Task = { id: string; title: string; done: boolean; steps: { id: string; title: string; done: boolean }[] }
export type Session = { id: string; date: string; minutes: number; outcome: Outcome; intention: string; taskId?: string }
export type MusicTrack = { id: string; title: string; kind: 'builtin' | 'upload'; url?: string; source?: string; playlistIds: string[] }
export type Playlist = { id: string; name: string; trackIds: string[]; builtin: boolean }
export type MusicLibrary = { tracks: MusicTrack[]; playlists: Playlist[]; activePlaylistId: string; currentTrackId?: string; repeat: boolean; musicVolume: number; soundVolume: number }
export type Progress = {
  tasks: Task[]; sessions: Session[]; focusMinutes: number; breakMinutes: number; remainingMs: number;
  running: boolean; phase: 'focus' | 'break'; coins: number; xp: number; level: number; streak: number;
  lastDay?: string; plantGrowth: number; room: string; owned: string[]; selected: string[];
  toggles: Record<string, boolean>; weather: 'clear' | 'rain' | 'snow'; dayOffset: number;
  distractions: { text: string; date: string }[];
  upgrades: Record<string, number>;
  music: MusicLibrary;
  itemPositions: Record<string, { x: number; y: number }>;
}
export const initialProgress = (): Progress => ({
  tasks: [], sessions: [], focusMinutes: 25, breakMinutes: 5, remainingMs: 25 * 60_000, running: false,
  phase: 'focus', coins: 20, xp: 0, level: 1, streak: 0, plantGrowth: 0, room: 'living', owned: ['rug'],
  selected: ['rug'], toggles: { lamp: true }, weather: 'clear', dayOffset: 0, distractions: [], upgrades: {},
  itemPositions: {},
  music: {
    tracks: [
      { id: 'cc0-piano', title: 'Nostalgic Piano', kind: 'builtin', url: './audio/nostalgic-piano.mp3', source: 'Rafael Krux · CC0', playlistIds: ['pl-piano'] },
      { id: 'cc0-calm', title: 'Calm Sketch for Piano', kind: 'builtin', url: './audio/calm-sketch-piano.mp3', source: 'Kevin MacLeod · CC0', playlistIds: ['pl-calm'] },
      { id: 'cc0-lofi', title: 'Peace in Sunlight', kind: 'builtin', url: './audio/peace-in-sunlight.mp3', source: 'FreePD CC0 archive', playlistIds: ['pl-lofi'] },
      { id: 'cc0-rain', title: 'Rain', kind: 'builtin', url: './audio/rain.mp3', source: 'FreePD CC0 archive', playlistIds: ['pl-nature'] },
    ],
    playlists: [
      { id: 'pl-piano', name: 'Пианино', trackIds: ['cc0-piano'], builtin: true },
      { id: 'pl-calm', name: 'Спокойная', trackIds: ['cc0-calm'], builtin: true },
      { id: 'pl-lofi', name: 'Lo-fi', trackIds: ['cc0-lofi'], builtin: true },
      { id: 'pl-nature', name: 'Природа', trackIds: ['cc0-rain'], builtin: true },
    ], activePlaylistId: 'pl-piano', repeat: false, musicVolume: 0.35, soundVolume: 0.45,
  },
})

export function settleSession(progress: Progress, outcome: Outcome, intention: string, now = new Date(), taskId?: string): Progress {
  const date = now.toISOString().slice(0, 10)
  const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1)
  const previous = yesterday.toISOString().slice(0, 10)
  const streak = progress.lastDay === date ? progress.streak : progress.lastDay === previous ? progress.streak + 1 : 1
  const minutes = progress.focusMinutes
  const xp = progress.xp + (outcome === 'done' ? 25 : outcome === 'partial' ? 15 : 8)
  const level = Math.floor(xp / 100) + 1
  return { ...progress, sessions: [...progress.sessions, { id: crypto.randomUUID(), date, minutes, outcome, intention, taskId }],
    running: false, phase: 'focus', remainingMs: progress.focusMinutes * 60_000,
    coins: progress.coins + (outcome === 'done' ? 12 : outcome === 'partial' ? 7 : 3), xp, level, streak,
    lastDay: date, plantGrowth: progress.plantGrowth + 1 }
}

export function weekStats(progress: Progress, now = new Date()) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - (6 - i)); return d.toISOString().slice(0, 10) })
  return days.map(date => ({ date, sessions: progress.sessions.filter(s => s.date === date).length,
    minutes: progress.sessions.filter(s => s.date === date).reduce((sum, s) => sum + s.minutes, 0) }))
}
export function portableProgress(progress: Progress): Omit<Progress, 'music'> {
  const { music: _excluded, ...portable } = progress
  return structuredClone(portable)
}

export const SHOP = [
  { id: 'rug', name: 'Мягкий ковёр', icon: '▰', price: 0, kind: 'Ковёр', color: '#d6a078' },
  { id: 'plant', name: 'Монстера', icon: '♣', price: 18, kind: 'Растение', color: '#719675' },
  { id: 'bookshelf', name: 'Книжная полка', icon: '▤', price: 30, kind: 'Мебель', color: '#b6754e' },
  { id: 'window', name: 'Витраж', icon: '▦', price: 24, kind: 'Декор', color: '#a8c7c6' },
  { id: 'catbed', name: 'Лежанка кота', icon: '◡', price: 22, kind: 'Для кота', color: '#d9aeb2' },
  { id: 'fireplace', name: 'Камин', icon: '♨', price: 45, kind: 'Уют', color: '#c97854' },
]

export const ROOMS = [
  { id: 'living', name: 'Гостиная', unlock: 0, icon: '⌂' }, { id: 'kitchen', name: 'Кухня', unlock: 2, icon: '♨' },
  { id: 'library', name: 'Библиотека', unlock: 4, icon: '▤' }, { id: 'balcony', name: 'Балкон', unlock: 7, icon: '☼' },
  { id: 'studio', name: 'Студия', unlock: 10, icon: '♫' },
]
export function isRoomUnlocked(level: number, roomId: string) {
  const room = ROOMS.find(item => item.id === roomId)
  return !!room && level >= room.unlock + 1
}

export const ACHIEVEMENTS = [
  { id: 'first', title: 'Первый лучик', note: 'Завершить первую фокус-сессию', icon: '☀', unlocked: (p: Progress) => p.sessions.length >= 1 },
  { id: 'hours', title: 'Тихая сила', note: 'Провести 5 часов в фокусе', icon: '◷', unlocked: (p: Progress) => p.sessions.reduce((sum, s) => sum + s.minutes, 0) >= 300 },
  { id: 'streak', title: 'Растём рядом', note: 'Фокусироваться 3 дня подряд', icon: '🌱', unlocked: (p: Progress) => p.streak >= 3 },
  { id: 'home', title: 'Дома хорошо', note: 'Собрать 3 украшения для комнаты', icon: '⌂', unlocked: (p: Progress) => p.owned.length >= 3 },
]
