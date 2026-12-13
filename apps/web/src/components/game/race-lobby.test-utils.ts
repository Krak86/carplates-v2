import type { RacePlayer } from '@carplates/shared'

export const player = (id: string, over: Partial<RacePlayer> = {}): RacePlayer => ({
  id,
  name: { id: 0, n: 1 },
  avatar: 0,
  status: 'free',
  car: { body: 'sedan', color: '#c4161c' },
  ...over
})
