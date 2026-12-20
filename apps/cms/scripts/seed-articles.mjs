// Seeds a few published car articles (uk + en) into the local dev CMS, from the CLI instead of the admin dashboard.
//
//   npm run seed:articles    (from apps/cms; Postgres of the dev compose stack must be up: `pnpm db:up`)
//
// Boots Strapi in this process (no HTTP server, no admin panel) and writes through the document service, like
// scripts/api-check.mjs. Idempotent: an article whose uk slug already exists is skipped, nothing is updated or deleted.
// Covers are not set (add them in the dashboard). Safety: refuses to run unless the DB is `strapi` on localhost.
// Never read or write apps/cms/.env from here.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))

// Dev placeholders, same as the compose service `cms`. Env that is already set wins.
const env = {
  NODE_ENV: 'production',
  STRAPI_TELEMETRY_DISABLED: 'true',
  STRAPI_PLUGIN_I18N_INIT_LOCALE_CODE: 'uk',
  DATABASE_CLIENT: 'postgres',
  DATABASE_HOST: 'localhost',
  DATABASE_PORT: '5432',
  DATABASE_NAME: 'strapi',
  DATABASE_USERNAME: 'strapi',
  DATABASE_PASSWORD: 'strapi',
  DATABASE_SSL: 'false',
  DATABASE_POOL_MIN: '1',
  DATABASE_POOL_MAX: '4',
  APP_KEYS: 'dev-key-a,dev-key-b,dev-key-c,dev-key-d',
  API_TOKEN_SALT: 'dev-api-token-salt',
  ADMIN_JWT_SECRET: 'dev-admin-jwt-secret',
  TRANSFER_TOKEN_SALT: 'dev-transfer-token-salt',
  JWT_SECRET: 'dev-jwt-secret',
  ENCRYPTION_KEY: 'dev-encryption-key'
}
for (const [key, value] of Object.entries(env)) process.env[key] ??= value

if (
  process.env.DATABASE_NAME !== 'strapi' ||
  !['localhost', '127.0.0.1'].includes(process.env.DATABASE_HOST) ||
  process.env.DATABASE_URL
) {
  console.error('Refusing to run: this script writes content, point it at DB `strapi` on localhost only.')
  process.exit(2)
}

// Blocks-field builders
const run = value => ({ type: 'text', text: value })
const p = value => ({ type: 'paragraph', children: [run(value)] })
const h = value => ({ type: 'heading', level: 2, children: [run(value)] })
const ul = items => ({
  type: 'list',
  format: 'unordered',
  children: items.map(item => ({ type: 'list-item', children: [run(item)] }))
})

const ARTICLES = [
  {
    uk: {
      slug: 'yak-prochytaty-vin-kod',
      title: 'Як прочитати VIN-код автомобіля',
      excerpt:
        'VIN складається з 17 символів, і кожна група розповідає про авто: виробника, модель, рік випуску та завод. Розбираємо, що саме означають ці символи.',
      body: [
        p(
          'VIN (Vehicle Identification Number) - унікальний номер кузова, який отримує кожен автомобіль на заводі. Він складається з 17 символів: цифр і латинських літер, без літер I, O та Q, щоб їх не плутали з 1 і 0.'
        ),
        h('З чого складається VIN'),
        ul([
          'Символи 1-3 (WMI) - виробник і країна. Наприклад, WVW - Volkswagen, JTD - Toyota.',
          "Символи 4-9 (VDS) - модель, кузов, двигун. Дев'ятий символ - контрольна цифра, яку обов'язково перевіряють у США.",
          'Символ 10 - модельний рік (за 30-річним циклом: R - 2024, S - 2025, T - 2026).',
          'Символ 11 - завод, на якому зібрали авто.',
          'Символи 12-17 - порядковий серійний номер.'
        ]),
        h('Де знайти VIN'),
        p(
          'Зазвичай VIN вибито на кузові або рамі, а також дублюється на табличці біля нижнього краю лобового скла та в техпаспорті. Перед покупкою звіряйте всі три місця: якщо номери відрізняються або табличку переклеювали, це серйозний привід відмовитися від угоди.'
        ),
        h('Що робити з VIN далі'),
        p(
          'Номер можна ввести в пошук за VIN: так видно марку, модель і рік, а також історію реєстрацій, якщо авто є в реєстрі. Це швидкий спосіб перевірити, чи збігаються слова продавця з даними.'
        )
      ],
      seo: {
        metaTitle: 'Як прочитати VIN-код автомобіля',
        metaDescription:
          'Що означають 17 символів VIN: виробник, модель, рік випуску, завод. Де шукати номер на авто і як звіряти документи.'
      }
    },
    en: {
      slug: 'how-to-read-a-car-vin',
      title: 'How to read a car VIN',
      excerpt:
        'A VIN has 17 characters and every group tells you something: the maker, the model, the model year and the plant. Here is what each part means.',
      body: [
        p(
          'A VIN (Vehicle Identification Number) is a unique number every car gets at the factory. It has 17 characters, digits and Latin letters, and never uses the letters I, O or Q so they cannot be mistaken for 1 and 0.'
        ),
        h('What a VIN is made of'),
        ul([
          'Characters 1-3 (WMI) - the maker and country. For example WVW is Volkswagen, JTD is Toyota.',
          'Characters 4-9 (VDS) - model, body style, engine. The ninth character is a check digit, which is mandatory in the US.',
          'Character 10 - the model year, on a 30-year cycle (R is 2024, S is 2025, T is 2026).',
          'Character 11 - the plant that built the car.',
          'Characters 12-17 - the serial number.'
        ]),
        h('Where to find it'),
        p(
          'The VIN is usually stamped into the body or frame, repeated on a plate at the bottom of the windscreen and printed in the registration document. Compare all three before buying: if they differ, or the plate looks re-riveted, walk away.'
        ),
        h('What to do with it'),
        p(
          "Enter the number into a VIN search to see the make, model and year, plus the registration history when the car is in the registry. It is a quick way to check whether the seller's story matches the data."
        )
      ],
      seo: {
        metaTitle: 'How to read a car VIN',
        metaDescription:
          'What the 17 VIN characters mean: maker, model, model year, plant. Where to find the number and how to compare it with documents.'
      }
    }
  },
  {
    uk: {
      slug: 'yak-pereviryty-bu-avto-pered-kupivleyu',
      title: 'Як перевірити вживане авто перед купівлею',
      excerpt:
        "Короткий чекліст: документи, номерні знаки і VIN, стан кузова, пробіг і тест-драйв. П'ять хвилин перевірки можуть заощадити тисячі.",
      body: [
        p(
          'Вживане авто - це завжди компроміс між ціною й ризиком. Більшість неприємних сюрпризів можна побачити ще до торгу, якщо знати, куди дивитися.'
        ),
        h('1. Документи й номери'),
        ul([
          'Прізвище власника в свідоцтві про реєстрацію має збігатися з паспортом продавця.',
          'VIN у документі, на кузові та на табличці під лобовим склом - однаковий.',
          'Перевірте номерний знак і VIN у відкритих реєстрах: чи не в розшуку авто, скільки було власників, чи були обмеження.'
        ]),
        h('2. Кузов і салон'),
        ul([
          'Нерівні зазори між деталями й різний відтінок фарби вказують на ремонт після ДТП.',
          'Товщиномір покаже перефарбовані елементи: заводська фарба зазвичай 90-150 мкм, шпаклівка дає в рази більше.',
          'Зношена кермова обшивка й педалі при "малому" пробігу - привід сумніватися в одометрі.'
        ]),
        h('3. Двигун і тест-драйв'),
        p(
          'Просіть завести двигун холодним: стук, дим або довгий запуск видно саме тоді. Під час поїздки слухайте підвіску на нерівностях, перевірте гальма і те, чи не тягне авто вбік на прямій.'
        ),
        h('4. Не соромтеся діагностики'),
        p(
          'Якщо авто сподобалося, домовтеся про діагностику на СТО за ваш рахунок. Серйозний продавець погодиться, а несерйозний сам себе видасть.'
        )
      ],
      seo: {
        metaTitle: 'Як перевірити вживане авто перед купівлею',
        metaDescription:
          'Чекліст покупця: документи, VIN, кузов, пробіг, холодний запуск і тест-драйв. Що перевірити, поки не віддали гроші.'
      }
    },
    en: {
      slug: 'how-to-check-a-used-car-before-buying',
      title: 'How to check a used car before buying',
      excerpt:
        'A short checklist: documents, plates and VIN, bodywork, mileage and a test drive. Five minutes of checking can save you thousands.',
      body: [
        p(
          'A used car is always a trade-off between price and risk. Most nasty surprises are visible before you haggle, if you know where to look.'
        ),
        h('1. Documents and numbers'),
        ul([
          "The owner name in the registration certificate must match the seller's ID.",
          'The VIN in the document, on the body and on the plate under the windscreen must be identical.',
          'Check the plate and the VIN in open registries: is the car wanted, how many owners did it have, were there restrictions.'
        ]),
        h('2. Body and interior'),
        ul([
          'Uneven panel gaps and slightly different paint shades point to a repair after a crash.',
          'A paint thickness gauge reveals repainted panels: factory paint is usually 90-150 microns, body filler adds several times more.',
          'A worn steering wheel and pedals on a "low mileage" car are a reason to doubt the odometer.'
        ]),
        h('3. Engine and test drive'),
        p(
          'Ask to start the engine cold: knocking, smoke or a long crank only show up then. On the drive, listen to the suspension over bumps, test the brakes and see whether the car pulls to one side on a straight road.'
        ),
        h('4. Do not skip a diagnostic'),
        p(
          'If you like the car, agree on a garage inspection at your expense. A serious seller will agree, an unserious one gives themselves away.'
        )
      ],
      seo: {
        metaTitle: 'How to check a used car before buying',
        metaDescription:
          'A buyer checklist: documents, VIN, bodywork, mileage, cold start and test drive. What to inspect before you pay.'
      }
    }
  },
  {
    uk: {
      slug: 'elektromobil-hibryd-chy-benzyn',
      title: 'Електромобіль, гібрид чи бензин: що обрати',
      excerpt:
        'Чим відрізняються HEV, PHEV, BEV і класичний ДВЗ, кому який тип підходить і на що звернути увагу, купуючи вживане авто.',
      body: [
        p('Сьогодні на вторинному ринку є чотири основні типи силових установок, і кожен виграє в своїх умовах.'),
        h('Типи в двох словах'),
        ul([
          'ДВЗ (бензин, дизель, газ) - класика: проста заправка, дешеве обслуговування, розвинений сервіс.',
          'HEV (гібрид) - двигун плюс невелика батарея, яка заряджається сама під час їзди. Зарядка з розетки не потрібна.',
          'PHEV (плагін-гібрид) - більша батарея, яку заряджають від розетки: зазвичай кілька десятків кілометрів на електриці, далі працює двигун.',
          'BEV (електромобіль) - тільки батарея та електромотор: ніяких викидів і мінімум рухомих деталей, але важливі зарядка вдома або поруч.'
        ]),
        h('Кому що підходить'),
        p(
          'Для щоденних поїздок по місту з гаражем або двором із розеткою електромобіль найвигідніший. Якщо ви часто їздите на далекі відстані, а зарядна інфраструктура вам незручна, гібрид або сучасний бензиновий мотор менш клопітні.'
        ),
        h('На що дивитися у вживаного'),
        p(
          'У гібрида і BEV головне - стан тягової батареї. Просіть звіт про її ємність (SoH) і перевіряйте, чи діє гарантія на батарею: у багатьох виробників це 8 років або близько 160 тисяч кілометрів.'
        )
      ],
      seo: {
        metaTitle: 'Електромобіль, гібрид чи бензин: що обрати',
        metaDescription:
          'HEV, PHEV, BEV чи ДВЗ: різниця, плюси й мінуси кожного типу та що перевірити, купуючи вживане авто.'
      }
    },
    en: {
      slug: 'electric-hybrid-or-petrol',
      title: 'Electric, hybrid or petrol: which to choose',
      excerpt:
        'How HEV, PHEV, BEV and a classic combustion engine differ, who each one suits and what to check when buying used.',
      body: [
        p('Four main powertrain types are on the used market today, and each wins in its own conditions.'),
        h('The types in a nutshell'),
        ul([
          'ICE (petrol, diesel, LPG) - the classic: easy refuelling, cheap servicing, a mature repair network.',
          'HEV (hybrid) - an engine plus a small battery that charges itself while driving. No plug needed.',
          'PHEV (plug-in hybrid) - a bigger battery you charge from a socket: usually a few dozen kilometres on electricity, then the engine takes over.',
          'BEV (electric) - only a battery and an electric motor: no tailpipe emissions and few moving parts, but you need home or nearby charging.'
        ]),
        h('Who each one suits'),
        p(
          'For daily city driving with a garage or a yard socket, an electric car is the cheapest to run. If you often drive long distances and charging is inconvenient, a hybrid or a modern petrol engine is less hassle.'
        ),
        h('What to check on a used one'),
        p(
          'For hybrids and BEVs the key thing is the traction battery. Ask for a state-of-health (SoH) report and check whether the battery warranty is still valid: many makers give 8 years or about 160,000 km.'
        )
      ],
      seo: {
        metaTitle: 'Electric, hybrid or petrol: which to choose',
        metaDescription:
          'HEV, PHEV, BEV or ICE: the differences, pros and cons of each type and what to check when buying a used car.'
      }
    }
  },
  {
    uk: {
      slug: 'yak-chytaty-markuvannia-shyn',
      title: 'Як читати маркування шин',
      excerpt:
        '205/55 R16 91V - що означає кожне число та літера на боковині шини, і як за кодом DOT дізнатися її вік.',
      body: [
        p(
          'На боковині кожної шини є ряд цифр і літер. Вони допомагають підібрати правильний розмір і не купити шину, якій уже забагато років.'
        ),
        h('Розмір: 205/55 R16 91V'),
        ul([
          '205 - ширина протектора в міліметрах.',
          '55 - висота профілю у відсотках від ширини (тут 55% від 205 мм).',
          'R - радіальна конструкція, 16 - діаметр диска в дюймах.',
          '91 - індекс навантаження: 91 відповідає 615 кг на одну шину.',
          'V - індекс швидкості: до 240 км/год.'
        ]),
        h('Вік шини за кодом DOT'),
        p(
          'Останні чотири цифри коду DOT - тиждень і рік виготовлення. Наприклад, 2324 означає 23-й тиждень 2024 року. Шини, яким уже понад 6 років, варто оглядати уважніше, а після 10 років їх радять міняти навіть із гарним протектором: гума твердішає і втрачає зчеплення.'
        ),
        h('Глибина протектора'),
        p(
          'Законний мінімум для легкового авто - 1,6 мм, але гальмівний шлях на мокрій дорозі помітно зростає вже після 3 мм. Для зими краще мати не менше 4 мм.'
        )
      ],
      seo: {
        metaTitle: 'Як читати маркування шин',
        metaDescription:
          'Розшифровка розміру шини 205/55 R16 91V, індексів навантаження і швидкості, коду DOT та мінімальної глибини протектора.'
      }
    },
    en: {
      slug: 'how-to-read-tyre-markings',
      title: 'How to read tyre markings',
      excerpt:
        '205/55 R16 91V - what each number and letter on the sidewall means, and how to find the tyre age from its DOT code.',
      body: [
        p(
          'Every tyre sidewall carries a row of digits and letters. They help you pick the right size and avoid buying a tyre that is already too old.'
        ),
        h('Size: 205/55 R16 91V'),
        ul([
          '205 - the tread width in millimetres.',
          '55 - the sidewall height as a percentage of the width (here 55% of 205 mm).',
          'R - radial construction, 16 - the rim diameter in inches.',
          '91 - the load index: 91 means 615 kg per tyre.',
          'V - the speed rating: up to 240 km/h.'
        ]),
        h('Tyre age from the DOT code'),
        p(
          'The last four digits of the DOT code are the week and year of manufacture. For example 2324 means week 23 of 2024. Tyres over 6 years old deserve a closer look, and after 10 years replacing them is advised even with good tread: the rubber hardens and loses grip.'
        ),
        h('Tread depth'),
        p(
          'The legal minimum for a car is 1.6 mm, but wet braking distances grow noticeably already below 3 mm. For winter, keep at least 4 mm.'
        )
      ],
      seo: {
        metaTitle: 'How to read tyre markings',
        metaDescription:
          'Decoding the 205/55 R16 91V tyre size, load and speed indexes, the DOT date code and minimum tread depth.'
      }
    }
  },
  {
    uk: {
      slug: 'shcho-oznachaie-viazkist-motornoi-olyvy',
      title: "Що означає в'язкість моторної оливи (5W-30)",
      excerpt:
        'Дві цифри на каністрі - це не "якість", а в\'язкість на холоді й у робочому режимі. Розбираємо, як підібрати оливу та коли її міняти.',
      body: [
        p(
          "На каністрі з оливою завжди є позначення на кшталт 5W-30. Це клас в'язкості за стандартом SAE, і він говорить про те, як олива поводиться при різних температурах."
        ),
        h('Як читати 5W-30'),
        ul([
          "5W - в'язкість на холоді (W від winter). Чим менше число, тим рідша олива і тим легше запуск взимку.",
          "30 - в'язкість при робочій температурі двигуна, близько 100 градусів. Більше число - густіша плівка."
        ]),
        h('Як підібрати'),
        p(
          "Найважливіше правило: дивитися в інструкцію до авто. Виробник вказує не лише клас в'язкості, а й допуски (ACEA, API або власні, на кшталт VW 504 00). Олива без потрібного допуску може зашкодити сучасним фільтрам сажі та каталізаторам."
        ),
        h('Коли міняти'),
        p(
          'У середньому раз на 10-15 тисяч кілометрів або раз на рік, що настане раніше. Якщо ви їздите коротко, у заторах або на холодному двигуні, міняйте частіше: такий режим старить оливу швидше, ніж довга траса.'
        )
      ],
      seo: {
        metaTitle: "Що означає в'язкість моторної оливи (5W-30)",
        metaDescription:
          'Як читати позначення 5W-30, чому в інструкції важливі допуски й через який пробіг міняти моторну оливу.'
      }
    },
    en: {
      slug: 'what-engine-oil-viscosity-means',
      title: 'What engine oil viscosity (5W-30) means',
      excerpt:
        'The two numbers on the can are not "quality" but viscosity when cold and at working temperature. How to pick an oil and when to change it.',
      body: [
        p(
          'An oil can always carries a label like 5W-30. It is the SAE viscosity grade, and it tells you how the oil behaves at different temperatures.'
        ),
        h('How to read 5W-30'),
        ul([
          '5W - viscosity when cold (W is for winter). The lower the number, the thinner the oil and the easier the winter start.',
          '30 - viscosity at the engine working temperature, around 100 degrees Celsius. A higher number means a thicker film.'
        ]),
        h('How to choose'),
        p(
          "The key rule: read the owner's manual. The maker lists not only the viscosity grade but also approvals (ACEA, API or their own, such as VW 504 00). An oil without the right approval can harm modern particulate filters and catalysts."
        ),
        h('When to change it'),
        p(
          'On average every 10,000-15,000 km or once a year, whichever comes first. If you drive short trips, sit in traffic or run a cold engine, change it more often: that regime ages oil faster than a long motorway run.'
        )
      ],
      seo: {
        metaTitle: 'What engine oil viscosity (5W-30) means',
        metaDescription: 'How to read 5W-30, why approvals in the manual matter and how often to change engine oil.'
      }
    }
  }
]

const UID = 'api::article.article'
const LOCALES = ['uk', 'en']

// Cross-links: indexes into ARTICLES. Appended as a "Read also" list of links at the end of each body.
// URL shape is a guess until the Astro/Vue pages exist: `/articles/<slug>` (uk, default locale) and `/en/articles/<slug>`.
const RELATED = { 0: [1], 1: [0, 3], 2: [4], 3: [1, 4], 4: [3, 2] }
const READ_ALSO = { uk: 'Читайте також', en: 'Read also' }
const articlePath = (locale, slug) => (locale === 'uk' ? `/articles/${slug}/` : `/${locale}/articles/${slug}/`)
const withRelated = (index, locale) => {
  const links = RELATED[index].map(i => ({
    type: 'list-item',
    children: [
      { type: 'link', url: articlePath(locale, ARTICLES[i][locale].slug), children: [run(ARTICLES[i][locale].title)] }
    ]
  }))
  return {
    ...ARTICLES[index][locale],
    body: [
      ...ARTICLES[index][locale].body,
      h(READ_ALSO[locale]),
      { type: 'list', format: 'unordered', children: links }
    ]
  }
}

const main = async () => {
  const { compileStrapi, createStrapi } = require('@strapi/strapi')
  const compiled = await compileStrapi({ appDir })
  const app = await createStrapi({ appDir, distDir: compiled.distDir, serveAdminPanel: false }).load()
  let created = 0
  let skipped = 0

  try {
    const service = app.documents(UID)
    for (const [index, article] of ARTICLES.entries()) {
      const exists = await app.db.query(UID).findOne({ where: { slug: article.uk.slug, locale: 'uk' } })
      if (exists) {
        skipped++
        console.log(`skip     ${article.uk.slug} (already there)`)
        continue
      }
      const doc = await service.create({ data: withRelated(index, 'uk'), locale: 'uk', status: 'published' })
      for (const locale of LOCALES.filter(l => l !== 'uk')) {
        await service.update({ documentId: doc.documentId, locale, data: withRelated(index, locale) })
        await service.publish({ documentId: doc.documentId, locale })
      }
      created++
      console.log(`created  ${article.uk.slug} (${LOCALES.join(', ')}, published)`)
    }
  } finally {
    await app.destroy()
  }
  console.log(`\nDone: ${created} created, ${skipped} skipped.`)
}

try {
  await main()
  process.exit(0)
} catch (error) {
  console.error(error)
  process.exit(1)
}
