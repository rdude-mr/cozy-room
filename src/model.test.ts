import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, initialProgress, settleSession, weekStats } from './model'

describe('session progress', () => {
  it('rewards any reflection without negative points', () => {
    const start = initialProgress()
    const result = settleSession(start, 'distracted', 'Read docs', new Date('2026-12-24T12:00:00Z'))
    expect(result.coins).toBeGreaterThan(start.coins)
    expect(result.xp).toBeGreaterThan(start.xp)
    expect(result.sessions[0].intention).toBe('Read docs')
  })
  it('continues a streak only on consecutive session days', () => {
    const start = { ...initialProgress(), streak: 4, lastDay: '2026-12-23' }
    expect(settleSession(start, 'done', '', new Date('2026-12-24T12:00:00Z')).streak).toBe(5)
    expect(settleSession({ ...start, lastDay: '2026-12-20' }, 'done', '', new Date('2026-12-24T12:00:00Z')).streak).toBe(1)
  })
  it('groups work into seven daily buckets', () => {
    expect(weekStats(initialProgress(), new Date('2026-12-24T12:00:00Z'))).toHaveLength(7)
  })
  it('grows a plant after a session without reducing saved progress', () => {
    const start = { ...initialProgress(), plantGrowth: 2 }
    const result = settleSession(start, 'partial', 'Outline chapter', new Date('2026-12-24T12:00:00Z'))
    expect(result.plantGrowth).toBe(3)
    expect(result.coins).toBeGreaterThan(start.coins)
  })
  it('unlocks the first achievement gently after a session', () => {
    const start = initialProgress()
    const result = settleSession(start, 'partial', 'Begin', new Date('2026-12-24T12:00:00Z'))
    expect(ACHIEVEMENTS.find(item => item.id === 'first')?.unlocked(start)).toBe(false)
    expect(ACHIEVEMENTS.find(item => item.id === 'first')?.unlocked(result)).toBe(true)
  })
})
