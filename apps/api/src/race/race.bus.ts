import type { Outbound } from './race.types.js'

/** What one api instance tells the others: messages for players it may not hold, and sockets to close (a player removed for good). */
export type RaceBusEnvelope = { out: Outbound[]; closed: string[] }

/**
 * Players' sockets live on one api instance, but the services run on every instance (blue and green overlap during a deploy),
 * so a sweep on one must still reach a player connected to the other. The gateway delivers to its own sockets first and
 * publishes the same envelope here; a bus never calls back for what its own instance published.
 */
export interface RaceBus {
  publish(envelope: RaceBusEnvelope): Promise<void>
  subscribe(handler: (envelope: RaceBusEnvelope) => void): Promise<void>
  close(): Promise<void>
}

/** A single process: nothing to tell anybody. */
export class LocalRaceBus implements RaceBus {
  async publish(): Promise<void> {}
  async subscribe(): Promise<void> {}
  async close(): Promise<void> {}
}
