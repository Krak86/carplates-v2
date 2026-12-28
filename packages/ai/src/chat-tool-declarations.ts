// The chat's tool declarations, shared by the API (Gemini) and `pnpm ai:bakeoff --tools` (local model).
// No `@carplates/shared` import: the API Docker image builds this package before that one is copied in.

/** The model's view of one tool: JSON-schema parameters (Gemini `parametersJsonSchema`) and a short description. */
export type ChatToolDeclaration = { name: string; description: string; parametersJsonSchema: Record<string, unknown> }

export const CHAT_TOOL_ROWS = 10
export const CHAT_HISTORY_ROWS = 15

export const STATS_TOP_DIMENSIONS = ['brand', 'model', 'color', 'region', 'fuel', 'year', 'body', 'kind'] as const
export const AUCTION_TOP_DIMENSIONS = ['make', 'region', 'year', 'month'] as const

export const CHAT_TOOL_DECLARATIONS: ChatToolDeclaration[] = [
  {
    name: 'lookup_plate',
    description:
      'Current registration of a Ukrainian licence plate from the open state registry: make, model, year, colour, fuel, region, last operation, number of owners.',
    parametersJsonSchema: {
      type: 'object',
      properties: { plate: { type: 'string', description: 'Plate as the user wrote it, e.g. AA1234BB' } },
      required: ['plate']
    }
  },
  {
    name: 'plate_history',
    description: `Registration history of a plate, newest first (at most ${CHAT_HISTORY_ROWS} operations): date, operation, make, model, year.`,
    parametersJsonSchema: {
      type: 'object',
      properties: { plate: { type: 'string', description: 'Plate as the user wrote it' } },
      required: ['plate']
    }
  },
  {
    name: 'decode_vin',
    description: 'Decodes a 17-character VIN (NHTSA) and adds our registry data for it when we have any.',
    parametersJsonSchema: {
      type: 'object',
      properties: { vin: { type: 'string', description: '17-character VIN' } },
      required: ['vin']
    }
  },
  {
    name: 'stats_top',
    description: `Top ${CHAT_TOOL_ROWS} of the Ukrainian vehicle registry by number of distinct plates, for one dimension. With dimension "brand" and a region name it gives the top brands of that region.`,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        dimension: { type: 'string', enum: [...STATS_TOP_DIMENSIONS] },
        region: { type: 'string', description: 'Region name, only with dimension "brand"' }
      },
      required: ['dimension']
    }
  },
  {
    name: 'auction_top',
    description: `Top ${CHAT_TOOL_ROWS} of the Ukrainian state auction lots (Setam and Prozorro) by lot count, with sold lots and median sale price in UAH.`,
    parametersJsonSchema: {
      type: 'object',
      properties: { dimension: { type: 'string', enum: [...AUCTION_TOP_DIMENSIONS] } },
      required: ['dimension']
    }
  },
  {
    name: 'real_world_fuel',
    description:
      'Real-world fuel consumption of a car model from EU on-board meters (OBFCM, 2021-2023 cars), per registration year: real l/100 km (kWh/100 km), the official figure, the gap in percent and the number of cars. Plug-in hybrids carry the electric share instead of a gap. Give the make and model in Latin letters, e.g. Toyota, Corolla.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        make: { type: 'string', description: 'e.g. Toyota' },
        model: { type: 'string', description: 'e.g. Corolla' }
      },
      required: ['make', 'model']
    }
  },
  {
    name: 'compare_cars',
    description:
      'Side-by-side comparison page of two vehicles on carsua (/compare). Call it when the user wants to compare cars. Give each car as a plate, a VIN, or make + model + year (Latin make and model names, e.g. Kia, Sportage; the year is required for a model). Omit a car you cannot describe: the user then picks it on the page.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        a: { $ref: '#/$defs/slot' },
        b: { $ref: '#/$defs/slot' }
      },
      $defs: {
        slot: {
          type: 'object',
          properties: {
            plate: { type: 'string' },
            vin: { type: 'string' },
            make: { type: 'string', description: 'e.g. Kia' },
            model: { type: 'string', description: 'e.g. Sportage' },
            year: { type: 'integer', description: 'Model year, required with make and model' }
          }
        }
      }
    }
  }
]
