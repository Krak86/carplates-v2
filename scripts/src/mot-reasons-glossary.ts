/**
 * Fixed terms for the MOT reason translator: DVSA's wording has a few words NLLB mistranslates or leaves in English
 * (see rdw-recalls-glossary.ts for the same trick). Each is rewritten as a plainer English phrase before translating.
 */
type Term = { en: RegExp; replacement: string }

const TERMS: Term[] = [
  { en: /\btrack rod ends?\b/gi, replacement: 'steering tie rod end' },
  { en: /\bheadbearings?\b/gi, replacement: 'steering head bearing' },
  { en: /\bshackle pins?\b/gi, replacement: 'spring shackle pin' },
  { en: /\bgaiter\b/gi, replacement: 'rubber boot' },
  { en: /\bdecelerometer\b/gi, replacement: 'brake deceleration meter' },
  { en: /\bsills?\b/gi, replacement: 'body sill under the doors' },
  { en: /\bsilencer\b/gi, replacement: 'muffler' },
  { en: /\bcatalyst\b/gi, replacement: 'catalytic converter' },
  { en: /\bbrake discs?\b/gi, replacement: 'brake disc (rotor)' },
  { en: /\btyres?\b/gi, replacement: 'car tire' },
  { en: /\bsuspension\b/gi, replacement: 'car suspension' },
  { en: /\bclutch lever\b/gi, replacement: 'motorcycle clutch handle' },
  { en: /\bdrive belt\b/gi, replacement: 'transmission belt' },
  { en: /\bdrive chain\b/gi, replacement: 'motorcycle chain' },
  { en: /\bsprocket\b/gi, replacement: 'chain gear wheel' },
  { en: /\bfuel cap\b/gi, replacement: 'fuel tank cap' },
  { en: /\bfootrests?\b/gi, replacement: 'foot pegs' },
  { en: /\briders seat\b/gi, replacement: 'rider seat' },
  { en: /\bpassenger's seat\b/gi, replacement: 'passenger seat' },
  { en: /\bdriver's seat\b/gi, replacement: 'driver seat' },
  { en: /\bflexible couplings?\b/gi, replacement: 'flexible joint' },
  { en: /\bengine mountings?\b/gi, replacement: 'engine support' },
  { en: /\bchassis condition\b/gi, replacement: 'chassis' },
  { en: /\bdoor condition\b/gi, replacement: 'door' },
  { en: /\bexcessively (worn|loose|tight|corroded|deteriorated)\b/gi, replacement: 'too $1' },
  { en: /\bworn to excess\b/gi, replacement: 'too worn' },
  { en: /\binsecure\b/gi, replacement: 'loose' },
  { en: /\badvisor(?:y|ies)\b/gi, replacement: 'warning' },
  { en: /\bMOT\b/g, replacement: 'vehicle inspection' }
]

/** English label with the glossary terms rewritten. */
export function applyMotGlossary(label: string): string {
  return TERMS.reduce((s, t) => s.replace(t.en, t.replacement), label).replace(/\s+/g, ' ')
}
