import type { ShareAlias, VehicleKind } from '@carplates/shared'

/** Server-side copy for link previews — the SPA's i18n bundles live in the web app, which the API can't import. */
export const LANGS = ['ua', 'ru', 'en'] as const
export type Lang = (typeof LANGS)[number]

export const DEFAULT_LANG: Lang = 'ua'

export const OG_LOCALE: Record<Lang, string> = { ua: 'uk_UA', ru: 'ru_RU', en: 'en_US' }

/** `?lang=` from a share link; anything unrecognized falls back to the default (crawlers send no language). */
export function resolveLang(raw: unknown): Lang {
  return (LANGS as readonly string[]).includes(raw as string) ? (raw as Lang) : DEFAULT_LANG
}

export type PageText = { title: string; description: string }

export const SITE_NAME = 'Cars UA'

export const TAGLINE: Record<Lang, [string, string]> = {
  ua: ['Уся публічна інформація про авто', 'за номером або VIN'],
  ru: ['Вся публичная информация об авто', 'по номеру или VIN'],
  en: ['All public data about a car', 'by plate or VIN']
}

/** Static routes: one entry per route, rendered once per language (and cached by the controller). */
export const STATIC_PAGES: Record<string, Record<Lang, PageText>> = {
  '/': {
    ua: {
      title: 'Перевірка авто за номером або VIN в Україні | Cars UA',
      description:
        'Пошук авто за номерним знаком або VIN-кодом: марка, модель, рік, паливо, регіон та історія реєстрацій. Безкоштовно, без реклами, лише відкриті дані.'
    },
    ru: {
      title: 'Проверка авто по номеру или VIN в Украине | Cars UA',
      description:
        'Поиск авто по номерному знаку или VIN-коду: марка, модель, год, топливо, регион и история регистраций. Бесплатно, без рекламы, только открытые данные.'
    },
    en: {
      title: 'Ukrainian car lookup by plate or VIN | Cars UA',
      description:
        'Look up a vehicle by Ukrainian plate number or VIN: make, model, year, fuel, region and registration history. Free, no ads, open data only.'
    }
  },
  '/about': {
    ua: {
      title: 'Про Cars UA: пошук авто на відкритих даних України',
      description:
        'Звідки дані (data.gov.ua), як працює пошук за номером і VIN та що таке Cars UA: сервіс на відкритих даних про транспортні засоби України.'
    },
    ru: {
      title: 'О Cars UA: поиск авто на открытых данных Украины',
      description:
        'Откуда данные (data.gov.ua), как работает поиск по номеру и VIN и что такое Cars UA: сервис на открытых данных о транспортных средствах Украины.'
    },
    en: {
      title: 'About Cars UA: car lookup on Ukrainian open data',
      description:
        'Where the data comes from (data.gov.ua), how plate and VIN search works, and what Cars UA is: a service built on open vehicle data from Ukraine.'
    }
  },
  '/install': {
    ua: {
      title: 'Cars UA - Встановлення застосунку',
      description:
        'Як встановити Cars UA на телефон чи комп’ютер, що працює офлайн, як оновити або видалити застосунок.'
    },
    ru: {
      title: 'Cars UA - Установка приложения',
      description:
        'Как установить Cars UA на телефон или компьютер, что работает офлайн, как обновить или удалить приложение.'
    },
    en: {
      title: 'Cars UA - Install the app',
      description:
        'How to install Cars UA on your phone or computer, what works offline, and how to update or remove it.'
    }
  },
  '/ai': {
    ua: {
      title: 'Cars UA - ШІ та моделі',
      description: 'Які нейромережі й ШІ-сервіси використовує Cars UA, де вони працюють і для яких функцій.'
    },
    ru: {
      title: 'Cars UA - ИИ и модели',
      description: 'Какие нейросети и ИИ-сервисы использует Cars UA, где они работают и для каких функций.'
    },
    en: {
      title: 'Cars UA - AI and models',
      description: 'Which neural models and AI services Cars UA uses, where they run and which features rely on them.'
    }
  },
  '/mcp': {
    ua: {
      title: 'Cars UA - ШІ-конектор (MCP)',
      description:
        'Підключіть Cars UA до Claude, ChatGPT, Cursor чи VS Code через MCP: статистика реєстру, каталог моделей і пошук по статтях та законах. Безкоштовно, лише читання.'
    },
    ru: {
      title: 'Cars UA - ИИ-коннектор (MCP)',
      description:
        'Подключите Cars UA к Claude, ChatGPT, Cursor или VS Code через MCP: статистика реестра, каталог моделей и поиск по статьям и законам. Бесплатно, только чтение.'
    },
    en: {
      title: 'Cars UA - AI connector (MCP)',
      description:
        'Connect Cars UA to Claude, ChatGPT, Cursor or VS Code over MCP: registry statistics, the car model catalog and search over guides and law. Free and read-only.'
    }
  },
  '/privacy': {
    ua: { title: 'Cars UA - Політика конфіденційності', description: 'Які дані ми зберігаємо і чого не збираємо.' },
    ru: { title: 'Cars UA - Политика конфиденциальности', description: 'Какие данные мы храним и чего не собираем.' },
    en: { title: 'Cars UA - Privacy policy', description: 'What data we keep and what we do not collect.' }
  },
  '/terms': {
    ua: { title: 'Cars UA - Умови користування', description: 'Правила користування сервісом Cars UA.' },
    ru: { title: 'Cars UA - Условия использования', description: 'Правила использования сервиса Cars UA.' },
    en: { title: 'Cars UA - Terms of use', description: 'The rules for using Cars UA.' }
  },
  '/contact': {
    ua: {
      title: 'Cars UA - Контакти та замовлення застосунків',
      description:
        'Напишіть команді Cars UA або замовте новий застосунок: вебзастосунки, інструменти на відкритих даних.'
    },
    ru: {
      title: 'Cars UA - Контакты и заказ приложений',
      description:
        'Напишите команде Cars UA или закажите новое приложение: веб-приложения, инструменты на открытых данных.'
    },
    en: {
      title: 'Cars UA - Contact and custom apps',
      description: 'Write to the Cars UA team or order a new app: web apps and tools built on open data.'
    }
  },
  '/sitemap': {
    ua: {
      title: 'Cars UA - Карта сайту',
      description: 'Усі сторінки Cars UA за розділами: пошук, статистика, довідник, ігри та інше.'
    },
    ru: {
      title: 'Cars UA - Карта сайта',
      description: 'Все страницы Cars UA по разделам: поиск, статистика, справочник, игры и другое.'
    },
    en: {
      title: 'Cars UA - Sitemap',
      description: 'Every Cars UA page by section: search, statistics, guides, games and more.'
    }
  },
  '/data-status': {
    ua: {
      title: 'Cars UA - Актуальність даних',
      description:
        'За який період реєстри в базі Cars UA, коли востаннє оновлювалось кожне джерело і що застаріло: щодня, щомісяця, раз на пів року.'
    },
    ru: {
      title: 'Cars UA - Актуальность данных',
      description:
        'За какой период реестры в базе Cars UA, когда в последний раз обновлялся каждый источник и что устарело: ежедневно, ежемесячно, раз в полгода.'
    },
    en: {
      title: 'Cars UA - Data freshness',
      description:
        'The period the Cars UA registry data covers, when each source was last updated and what is stale: daily, monthly, half-yearly.'
    }
  },
  '/history': {
    ua: { title: 'Cars UA - Історія пошуку', description: 'Ваші останні пошуки за номером і VIN.' },
    ru: { title: 'Cars UA - История поиска', description: 'Ваши последние поиски по номеру и VIN.' },
    en: { title: 'Cars UA - Search history', description: 'Your recent plate and VIN searches.' }
  },
  '/favorites': {
    ua: { title: 'Cars UA - Обране', description: 'Збережені вами автомобілі.' },
    ru: { title: 'Cars UA - Избранное', description: 'Сохранённые вами автомобили.' },
    en: { title: 'Cars UA - Favorites', description: 'Vehicles you saved.' }
  },
  '/cars': {
    ua: {
      title: 'Авто в Україні за марками та моделями | Cars UA',
      description:
        'Каталог марок і моделей авто на обліку в Україні: кількість авто, роки випуску, паливо та регіони за відкритими даними реєстру.'
    },
    ru: {
      title: 'Авто в Украине по маркам и моделям | Cars UA',
      description:
        'Каталог марок и моделей авто на учёте в Украине: количество авто, годы выпуска, топливо и регионы по открытым данным реестра.'
    },
    en: {
      title: 'Cars in Ukraine by make and model | Cars UA',
      description:
        'A catalog of the makes and models registered in Ukraine: cars on the road, model years, fuel and regions from the open vehicle registry.'
    }
  },
  '/customs': {
    ua: {
      title: 'Калькулятор розмитнення авто 2026: мито, акциз, ПДВ | Cars UA',
      description:
        'Розрахуйте орієнтовну вартість розмитнення авто 2026: мито, акциз за віком і об’ємом двигуна, ПДВ та пенсійний збір для бензину, дизеля, гібрида й електромобіля.'
    },
    ru: {
      title: 'Калькулятор растаможки авто 2026: пошлина, акциз, НДС | Cars UA',
      description:
        'Рассчитайте ориентировочную стоимость растаможки авто 2026: пошлина, акциз по возрасту и объёму двигателя, НДС и пенсионный сбор для бензина, дизеля, гибрида и электромобиля.'
    },
    en: {
      title: 'Car import customs calculator 2026: duty, excise, VAT | Cars UA',
      description:
        'Estimate the Ukrainian customs cost of an imported car in 2026: duty, excise by age and engine size, VAT and the pension fee for petrol, diesel, hybrid and electric cars.'
    }
  },
  '/showroom': {
    ua: {
      title: 'Віртуальний шоурум: 360°, 3D і тюнінг авто | Cars UA',
      description:
        'Шукайте марку чи модель і відкривайте авто в 360°, у 3D-моделях та конфігураторі 3D-тюнінгу просто на сторінці. Далі - AR та XR.'
    },
    ru: {
      title: 'Виртуальный шоурум: 360°, 3D и тюнинг авто | Cars UA',
      description:
        'Ищите марку или модель и открывайте авто в 360°, в 3D-моделях и конфигураторе 3D-тюнинга прямо на странице. Дальше - AR и XR.'
    },
    en: {
      title: 'Virtual car showroom: 360°, 3D and tuning views | Cars UA',
      description:
        'Search a make or model and open the car in a 360° walk-around, community 3D models and a 3D tuning configurator. AR and XR next.'
    }
  },
  '/compare': {
    ua: {
      title: 'Порівняння двох авто: за номером, VIN або моделлю | Cars UA',
      description:
        'Порівняйте два авто поруч: потужність, розміри, вагу, витрату, ціну, безпеку та відгуки. Вкажіть номер, VIN або модель - показуємо лише ті дані, які є.'
    },
    ru: {
      title: 'Сравнение двух авто: по номеру, VIN или модели | Cars UA',
      description:
        'Сравните два авто рядом: мощность, размеры, вес, расход, цену, безопасность и отзывы. Укажите номер, VIN или модель - показываем только те данные, что есть.'
    },
    en: {
      title: 'Compare two cars by plate, VIN or model | Cars UA',
      description:
        'Put two cars side by side: power, size, weight, consumption, price, safety and reliability. Enter a plate, a VIN or a model - only data we actually hold is shown.'
    }
  },
  '/statistics': {
    ua: {
      title: 'Центр статистики Cars UA',
      description:
        'Уся статистика в одному місці: реєстр авто України, паливо та CO₂, краш-тести, ДТП, авто в розшуку й аукціони.'
    },
    ru: {
      title: 'Центр статистики Cars UA',
      description:
        'Вся статистика в одном месте: реестр авто Украины, топливо и CO₂, краш-тесты, ДТП, авто в розыске и аукционы.'
    },
    en: {
      title: 'Cars UA statistics hub',
      description:
        'All statistics in one place: the Ukrainian vehicle registry, fuel and CO₂, crash tests, road crashes, wanted cars and auctions.'
    }
  },
  '/stats': {
    ua: {
      title: 'Статистика авто в Україні: марки, кольори, паливо | Cars UA',
      description:
        'Найпопулярніші марки, кольори, паливо та регіони за відкритим реєстром транспортних засобів України. Дані з data.gov.ua.'
    },
    ru: {
      title: 'Статистика авто в Украине: марки, цвета, топливо | Cars UA',
      description:
        'Самые популярные марки, цвета, топливо и регионы по открытому реестру транспортных средств Украины. Данные с data.gov.ua.'
    },
    en: {
      title: 'Ukraine car statistics: makes, colours, fuels | Cars UA',
      description:
        "Most common makes, colours, fuels and regions in Ukraine's open vehicle registry. Data from data.gov.ua."
    }
  },
  '/wanted': {
    ua: {
      title: 'Авто в розшуку в Україні: за регіонами і марками | Cars UA',
      description: 'Скільки авто в розшуку в Україні, скільки знайдено, за регіонами, марками, кольорами та роками.'
    },
    ru: {
      title: 'Авто в розыске в Украине: по регионам и маркам | Cars UA',
      description: 'Сколько авто в розыске в Украине, сколько найдено, по регионам, маркам, цветам и годам.'
    },
    en: {
      title: 'Wanted vehicles in Ukraine: by region and make | Cars UA',
      description: 'How many vehicles are wanted in Ukraine and how many were found, by region, make, colour and year.'
    }
  },
  '/auctions': {
    ua: {
      title: 'Аукціони арештованих авто в Україні: лоти і ціни | Cars UA',
      description:
        'Легкові й вантажні авто з торгів СЕТАМ і Prozorro.Продажів: лоти, ціни продажу, статистика за регіонами, марками й роками.'
    },
    ru: {
      title: 'Аукционы арестованных авто в Украине: лоты и цены | Cars UA',
      description:
        'Легковые и грузовые авто с торгов СЕТАМ и Prozorro.Продажи: лоты, цены продажи, статистика по регионам, маркам и годам.'
    },
    en: {
      title: 'Ukrainian seized-car auctions: lots and statistics | Cars UA',
      description:
        'Cars and trucks from SETAM and Prozorro.Sale auctions in Ukraine: lots, sale prices and statistics by region, make and year.'
    }
  },
  '/fuel': {
    ua: {
      title: 'Витрата пального та CO₂ авто за марками й моделями | Cars UA',
      description:
        'Витрата пального та викиди CO₂ за марками й моделями авто, які їздять в Україні, за відкритим реєстром транспортних засобів.'
    },
    ru: {
      title: 'Расход топлива и CO₂ авто по маркам и моделям | Cars UA',
      description:
        'Расход топлива и выбросы CO₂ по маркам и моделям авто, которые ездят в Украине, по открытому реестру транспортных средств.'
    },
    en: {
      title: 'Car fuel economy and CO₂ emissions by make and model | Cars UA',
      description:
        'Fuel economy and CO₂ emissions by make and model for the cars driving in Ukraine, from the open vehicle registry.'
    }
  },
  '/safety': {
    ua: {
      title: 'Краш-тести авто: Euro NCAP, IIHS, NHTSA за моделями | Cars UA',
      description:
        'Результати краш-тестів Euro NCAP, IIHS, NHTSA та інших за марками й моделями авто, які їздять в Україні.'
    },
    ru: {
      title: 'Краш-тесты авто: Euro NCAP, IIHS, NHTSA по моделям | Cars UA',
      description:
        'Результаты краш-тестов Euro NCAP, IIHS, NHTSA и других по маркам и моделям авто, которые ездят в Украине.'
    },
    en: {
      title: 'Car crash tests: Euro NCAP, IIHS, NHTSA by model | Cars UA',
      description:
        'Euro NCAP, IIHS, NHTSA and other crash-test results by make and model for the cars driving in Ukraine.'
    }
  },
  '/road-safety': {
    ua: {
      title: 'Статистика ДТП в Україні: області, дороги, причини | Cars UA',
      description:
        'Загиблі та ДТП за областями (також на 100 000 авто), дорогами державного значення, причинами, годиною й днем тижня за даними Патрульної поліції.'
    },
    ru: {
      title: 'Статистика ДТП в Украине: области, дороги, причины | Cars UA',
      description:
        'Погибшие и ДТП по областям (также на 100 000 авто), дорогам государственного значения, причинам, часу и дню недели по данным Патрульной полиции.'
    },
    en: {
      title: 'Road crash statistics in Ukraine: regions and roads | Cars UA',
      description:
        'Deaths and crashes by region (also per 100,000 cars), state roads, causes, hour and weekday, from Patrol Police data.'
    }
  },
  '/alarms': {
    ua: {
      title: 'Мапа повітряних тривог по областях | Cars UA',
      description:
        'Де зараз діє повітряна тривога: область повністю чи частково. Лише інформація, не система оповіщення.'
    },
    ru: {
      title: 'Карта воздушных тревог по областям | Cars UA',
      description:
        'Где сейчас действует воздушная тревога: область полностью или частично. Только информация, не система оповещения.'
    },
    en: {
      title: 'Air raid alert map by region | Cars UA',
      description:
        'Where an air raid alert is active now: the whole region or part of it. Informational only, not a warning system.'
    }
  },
  '/releases': {
    ua: { title: 'Cars UA - Що нового', description: 'Історія змін Cars UA за днями: можливості, покращення, дані.' },
    ru: {
      title: 'Cars UA - Что нового',
      description: 'История изменений Cars UA по дням: возможности, улучшения, данные.'
    },
    en: {
      title: 'Cars UA - What’s new',
      description: 'A day-by-day log of Cars UA changes: features, improvements, data.'
    }
  },
  '/alternatives': {
    ua: {
      title: 'Порівняння з іншими сервісами перевірки авто | Cars UA',
      description:
        'Що є в Cars UA, а що в baza-gai, Opendatabot, AUTO.RIA, RST, carVertical і CARFAX: перевірка за номером і VIN, розшук, краш-тести, історія авто.'
    },
    ru: {
      title: 'Сравнение с другими сервисами проверки авто | Cars UA',
      description:
        'Что есть в Cars UA, а что в baza-gai, Opendatabot, AUTO.RIA, RST, carVertical и CARFAX: проверка по номеру и VIN, розыск, краш-тесты, история авто.'
    },
    en: {
      title: 'Compared to other vehicle-check services | Cars UA',
      description:
        'What Cars UA has versus baza-gai, Opendatabot, AUTO.RIA, RST, carVertical and CARFAX: plate and VIN lookup, wanted check, crash tests, vehicle history.'
    }
  },
  '/read': {
    ua: {
      title: 'Довідник авто: кузови, розміри, класи, електромобілі | Cars UA',
      description:
        'Авто простими словами на даних українського реєстру: типи кузова, розміри й класи, електромобілі, номерні знаки, реальні приклади.'
    },
    ru: {
      title: 'Справочник авто: кузова, размеры, классы, электромобили | Cars UA',
      description:
        'Авто простыми словами на данных украинского реестра: типы кузова, размеры и классы, электромобили, номерные знаки, реальные примеры.'
    },
    en: {
      title: 'Car guides: body types, sizes, classes, electric cars | Cars UA',
      description:
        'Cars explained on Ukrainian registry data: body types, sizes and classes, electric cars, number plates, real examples.'
    }
  },
  '/read/body-types': {
    ua: {
      title: 'Cars UA - Типи кузова авто',
      description:
        'Седан, хетчбек, універсал, SUV чи кросовер: чим вони відрізняються, з реальними прикладами з українського реєстру.'
    },
    ru: {
      title: 'Cars UA - Типы кузова авто',
      description:
        'Седан, хэтчбек, универсал, SUV или кроссовер: чем они отличаются, с реальными примерами из украинского реестра.'
    },
    en: {
      title: 'Cars UA - Car body types',
      description:
        'Sedan, hatchback, estate, SUV or crossover: how they differ, with real examples from the Ukrainian registry.'
    }
  },
  '/read/sizes': {
    ua: {
      title: 'Cars UA - Розміри та класи авто',
      description: 'Класи A, B, C, D, J, M за довжиною, чи влізе авто в паркомісце, пошук моделей за розміром.'
    },
    ru: {
      title: 'Cars UA - Размеры и классы авто',
      description: 'Классы A, B, C, D, J, M по длине, влезет ли авто на парковочное место, поиск моделей по размеру.'
    },
    en: {
      title: 'Car size classes A-M: does it fit a parking space? | Cars UA',
      description: 'The A, B, C, D, J and M classes by length, whether a car fits a parking space, and a size explorer.'
    }
  },
  '/read/fleet': {
    ua: {
      title: 'Cars UA - Що їздить Україною: кольори, паливо, вік',
      description: 'Найпопулярніші кольори, паливо та роки реєстрації авто в Україні - на даних відкритого реєстру.'
    },
    ru: {
      title: 'Cars UA - Что ездит по Украине: цвета, топливо, возраст',
      description: 'Самые популярные цвета, топливо и годы регистрации авто в Украине - на данных открытого реестра.'
    },
    en: {
      title: 'Cars UA - What Ukraine drives: colours, fuel, fleet age',
      description: 'The most common colours, fuels and registration years of cars in Ukraine, from the open registry.'
    }
  },
  '/read/plates': {
    ua: {
      title: 'Cars UA - Номерні знаки України: коди регіонів і формати',
      description:
        'З чого складається номер, які літери означають який регіон, старі й нові формати та номери без регіону.'
    },
    ru: {
      title: 'Cars UA - Номерные знаки Украины: коды регионов и форматы',
      description:
        'Из чего состоит номер, какие буквы означают какой регион, старые и новые форматы и номера без региона.'
    },
    en: {
      title: 'Ukrainian number plates: region codes and formats | Cars UA',
      description:
        'What a plate is made of, which letters mean which region, the old and new formats, and plates with no region.'
    }
  },
  '/read/generations': {
    ua: {
      title: 'Cars UA - Як авто росли за поколіннями: Octavia, Golf, Camry',
      description:
        'Довжина, ширина й колісна база кожного покоління популярних моделей - наскільки «Гольф» і «Октавія» виросли за десятиліття.'
    },
    ru: {
      title: 'Cars UA - Как авто росли по поколениям: Octavia, Golf, Camry',
      description:
        'Длина, ширина и колёсная база каждого поколения популярных моделей - насколько «Гольф» и «Октавия» выросли за десятилетия.'
    },
    en: {
      title: 'How cars grew across generations: Octavia, Golf, Camry | Cars UA',
      description:
        'Length, width and wheelbase of every generation of popular models - how much the Golf and the Octavia grew over the decades.'
    }
  },
  '/read/electric': {
    ua: {
      title: 'Cars UA - Електромобілі в Україні: роки, регіони, моделі',
      description:
        'Скільки в Україні електромобілів і гібридів, з яких років, де їх найбільше, які моделі лідирують і чим відрізняються роз’єми зарядки.'
    },
    ru: {
      title: 'Cars UA - Электромобили в Украине: годы, регионы, модели',
      description:
        'Сколько в Украине электромобилей и гибридов, каких лет, где их больше всего, какие модели лидируют и чем отличаются разъёмы зарядки.'
    },
    en: {
      title: 'Cars UA - Electric cars in Ukraine: years, regions, models',
      description:
        'How many electric cars and hybrids Ukraine has, which years they are from, where they are, which models lead and how the charging plugs differ.'
    }
  },
  '/read/auctions': {
    ua: {
      title: 'Cars UA - Аукціони авто: торги СЕТАМ, практика та історія',
      description:
        'Що таке лот на аукціоні арештованого майна, як узяти участь, що показують дані про лоти СЕТАМ, чим це відрізняється від США й Британії і що перевірити перед ставкою.'
    },
    ru: {
      title: 'Cars UA - Аукционы авто: торги СЕТАМ, практика и история',
      description:
        'Что такое лот на аукционе арестованного имущества, как принять участие, что показывают данные о лотах СЕТАМ, чем это отличается от США и Британии и что проверить перед ставкой.'
    },
    en: {
      title: 'Cars UA - Car auctions: SETAM sales, practice and history',
      description:
        'What a lot is at a seized-property auction, how to take part, what our SETAM lot data shows, how it differs from the USA and the UK and what to check before you bid.'
    }
  },
  '/read/driver-docs': {
    ua: {
      title: 'Cars UA - Документи водія: права, техпаспорт, поліс',
      description:
        'Що водій має возити з собою, з чого складаються посвідчення, свідоцтво про реєстрацію та поліс ОСЦПВ, які бувають категорії й де це перевірити. Словами, без копій бланків.'
    },
    ru: {
      title: 'Cars UA - Документы водителя: права, техпаспорт, полис',
      description:
        'Что водитель должен возить с собой, из чего состоят удостоверение, свидетельство о регистрации и полис ОСГПО, какие бывают категории и где это проверить. Словами, без копий бланков.'
    },
    en: {
      title: 'Cars UA - Driver documents: licence, registration, policy',
      description:
        'What a driver carries, what the licence, the registration certificate and the ОСЦПВ policy hold, how the categories differ and where to check. In words, with no copies of the forms.'
    }
  },
  '/read/imports': {
    ua: {
      title: 'Cars UA - Авто з-за кордону: імпорт, дилери, країна за VIN',
      description:
        'Скільки авто ввезено з-за кордону й скільки куплено через дилера, які моделі ввозять найчастіше, що VIN каже про країну виробництва і що перевірити перед купівлею.'
    },
    ru: {
      title: 'Cars UA - Авто из-за границы: импорт, дилеры, страна по VIN',
      description:
        'Сколько авто ввезено из-за границы и сколько куплено через дилера, какие модели ввозят чаще всего, что VIN говорит о стране сборки и что проверить перед покупкой.'
    },
    en: {
      title: 'Cars UA - Cars from abroad: imports, dealers, country by VIN',
      description:
        'How many cars were brought in from abroad and how many bought through a dealer, which models are imported most, what the VIN says about the country of build and what to check before buying.'
    }
  },
  '/read/safety': {
    ua: {
      title: 'Cars UA - Краш-тести: оцінки безпеки авто за моделями',
      description:
        'Які авто в Україні мають оцінки Euro NCAP, IIHS, JNCAP, C-NCAP і KNCAP, як вони змінюються за роками випуску, які моделі найкращі та найслабші і чого ці оцінки не кажуть.'
    },
    ru: {
      title: 'Cars UA - Краш-тесты: оценки безопасности авто по моделям',
      description:
        'Какие авто в Украине имеют оценки Euro NCAP, IIHS, JNCAP, C-NCAP и KNCAP, как они меняются по годам выпуска, какие модели лучшие и слабейшие и о чём эти оценки не говорят.'
    },
    en: {
      title: 'Cars UA - Crash tests: car safety ratings by year and model',
      description:
        'Which cars in Ukraine have Euro NCAP, IIHS, JNCAP, C-NCAP and KNCAP ratings, how they change with the model year, which models are the best and the weakest, and what the ratings do not tell you.'
    }
  },
  '/read/fuel': {
    ua: {
      title: 'Cars UA - Паливо й викиди CO₂: на чому їздить Україна',
      description:
        'Бензин, дизель, газ, гібрид чи електро: на чому їздить Україна, скільки CO₂ викидає середнє авто, як це змінюється за роками випуску, які моделі найчистіші та найвитратніші і як ми оцінюємо викиди.'
    },
    ru: {
      title: 'Cars UA - Топливо и выбросы CO₂: на чём ездит Украина',
      description:
        'Бензин, дизель, газ, гибрид или электро: на чём ездит Украина, сколько CO₂ выбрасывает среднее авто, как это меняется по годам, какие модели самые чистые и затратные и как мы оцениваем выбросы.'
    },
    en: {
      title: 'Cars UA - Fuel and CO₂ emissions: what Ukraine runs on',
      description:
        'Petrol, diesel, gas, hybrid or electric: what Ukraine runs on, how much CO₂ the average car emits, how it changes by year, which models are cleanest and most CO₂-heavy, and how we estimate it.'
    }
  },
  '/read/extremes': {
    ua: {
      title: 'Cars UA - Найважчі й найпотужніші авто в Україні',
      description:
        'Рекордсмени українського реєстру: яка модель найважча і найлегша, хто найпотужніший, має найбільший двигун, найвищий чи найдовший кузов і найбільший бак - та як читати ці рейтинги.'
    },
    ru: {
      title: 'Cars UA - Самые тяжёлые, лёгкие и мощные модели авто в Украине',
      description:
        'Рекордсмены украинского реестра: какая модель самая тяжёлая и лёгкая, кто самый мощный, с самым большим двигателем, самым высоким или длинным кузовом и самым большим баком - и как читать эти рейтинги.'
    },
    en: {
      title: 'Cars UA - Heaviest and most powerful car models in Ukraine',
      description:
        'The Ukrainian registry’s record holders: the heaviest, lightest and most powerful models, the biggest engine, the tallest or longest body and the largest fuel tank, and how to read these rankings.'
    }
  },
  '/read/recalls': {
    ua: {
      title: 'Cars UA - Відкликання авто і типові несправності моделей',
      description:
        'Що таке відкликання, чим воно відрізняється від типової несправності, скільки кампаній мають популярні моделі в ЄС, США й Канаді і що найчастіше ламається з пробігом за даними техогляду.'
    },
    ru: {
      title: 'Cars UA - Отзывы авто и типичные неисправности моделей',
      description:
        'Что такое отзыв, чем он отличается от типичной неисправности, сколько кампаний у популярных моделей в ЕС, США и Канаде и что чаще всего ломается с пробегом по данным техосмотра.'
    },
    en: {
      title: 'Cars UA - Car recalls and common faults by model',
      description:
        'What a recall is, how it differs from a common fault, how many campaigns popular models have in the EU, US and Canada, and what most often fails as mileage grows according to inspection data.'
    }
  },
  '/read/vin': {
    ua: {
      title: 'Cars UA - VIN-код: що означають 17 символів і де його знайти',
      description:
        'З чого складається VIN, як дізнатися виробника, країну й модельний рік, що таке контрольна цифра, де знайти VIN на авто, чому він не розбирається і як шукати за ним.'
    },
    ru: {
      title: 'Cars UA - VIN-код: что значат 17 символов и где его найти',
      description:
        'Из чего состоит VIN, как узнать производителя, страну и модельный год, что такое контрольная цифра, где найти VIN на авто, почему он не разбирается и как искать по нему.'
    },
    en: {
      title: 'VIN explained: what the 17 characters mean | Cars UA',
      description:
        'What a VIN is made of, how to read the maker, country and model year off it, the check digit, where to find it on a car, why it may not decode and how to search by it.'
    }
  },
  '/features': {
    ua: { title: 'Cars UA - Функції', description: 'Що ми створюємо для користувачів з обліковим записом.' },
    ru: { title: 'Cars UA - Функции', description: 'Что мы создаём для пользователей с учётной записью.' },
    en: { title: 'Cars UA - Features', description: 'What we are building for signed-in users.' }
  },
  '/news': {
    ua: { title: 'Cars UA - Автоновини', description: 'Свіжі автоновини з українських та світових видань.' },
    ru: { title: 'Cars UA - Автоновости', description: 'Свежие автоновости из украинских и мировых изданий.' },
    en: { title: 'Cars UA - Auto news', description: 'Fresh car news from Ukrainian and international outlets.' }
  },
  '/discuss': {
    ua: { title: 'Cars UA - Обговорення', description: 'Відгуки, ідеї та питання про Cars UA.' },
    ru: { title: 'Cars UA - Обсуждение', description: 'Отзывы, идеи и вопросы о Cars UA.' },
    en: { title: 'Cars UA - Discuss', description: 'Feedback, ideas and questions about Cars UA.' }
  },
  '/play': {
    ua: {
      title: 'Cars UA - Ігри',
      description: 'Вгадай область за номером, марку за логотипом та «більше чи менше» за даними реєстру.'
    },
    ru: {
      title: 'Cars UA - Игры',
      description: 'Угадай область по номеру, марку по логотипу и «больше или меньше» по данным реестра.'
    },
    en: {
      title: 'Cars UA - Games',
      description: 'Guess the region from a plate, the brand from a logo, and higher or lower on registry counts.'
    }
  },
  '/race': {
    ua: {
      title: 'Cars UA - Тест-драйв',
      description: 'Безкоштовна гра: проїдьтесь на седані, хетчбеку, позашляховику та іншому.'
    },
    ru: {
      title: 'Cars UA - Тест-драйв',
      description: 'Бесплатная игра: прокатитесь на седане, хэтчбеке, внедорожнике и другом.'
    },
    en: {
      title: 'Cars UA - Test drive',
      description: 'A free racing game: take a sedan, hatchback, SUV or anything else for a spin.'
    }
  },
  '/relax': {
    ua: { title: 'Cars UA - Релакс', description: 'Живий фон: карта, Земля з космосу, трафік та місто.' },
    ru: { title: 'Cars UA - Релакс', description: 'Живой фон: карта, Земля из космоса, трафик и город.' },
    en: { title: 'Cars UA - Relax', description: 'A live backdrop: map, Earth from space, traffic and city.' }
  },
  '/fun-cards': {
    ua: {
      title: 'Cars UA - Фан-документи',
      description:
        'Жартівливі картки у стилі посвідчення водія, техпаспорта та полісу: випадкові дані, фото, PNG і PDF. Завжди з водяним знаком ЗРАЗОК.'
    },
    ru: {
      title: 'Cars UA - Фан-документы',
      description:
        'Шуточные карточки в стиле водительского удостоверения, техпаспорта и полиса: случайные данные, фото, PNG и PDF. Всегда с водяным знаком ОБРАЗЕЦ.'
    },
    en: {
      title: 'Cars UA - Fun docs',
      description:
        'Novelty cards in the style of a driver licence, registration and liability policy: random data, a photo, PNG and PDF export. Always watermarked SPECIMEN.'
    }
  },
  '/advanced-search': {
    ua: {
      title: 'Cars UA - Розширений пошук',
      description: 'Пошук авто за маркою, моделлю, роком, кольором, паливом та регіоном.'
    },
    ru: {
      title: 'Cars UA - Расширенный поиск',
      description: 'Поиск авто по марке, модели, году, цвету, топливу и региону.'
    },
    en: {
      title: 'Cars UA - Advanced search',
      description: 'Search vehicles by make, model, year, color, fuel and region.'
    }
  },
  '/share': {
    ua: {
      title: 'Cars UA - Поділитися пошуком',
      description: 'Короткі посилання на пошук за номером, VIN, фото та AR-скан: копіюйте й діліться з готовим превʼю.'
    },
    ru: {
      title: 'Cars UA - Поделиться поиском',
      description: 'Короткие ссылки на поиск по номеру, VIN, фото и AR-скан: копируйте и делитесь с готовым превью.'
    },
    en: {
      title: 'Cars UA - Share a search',
      description: 'Short links to search by plate, VIN, photo and AR scan: copy and share them with a ready preview.'
    }
  }
}

/**
 * `/go/<alias>` link previews (share/campaign links, see `shareAliases.ts` in shared). Not in `STATIC_PAGES`: they stay out of
 * the sitemap and are `noindex`; the home page is their canonical.
 */
export const SHARE_ALIAS_PAGES: Record<ShareAlias, Record<Lang, PageText>> = {
  plate: {
    ua: {
      title: 'Пошук авто за номером | Cars UA',
      description: 'Введіть номерний знак і дізнайтеся марку, модель, рік, паливо, регіон та історію реєстрацій.'
    },
    ru: {
      title: 'Поиск авто по номеру | Cars UA',
      description: 'Введите номерной знак и узнайте марку, модель, год, топливо, регион и историю регистраций.'
    },
    en: {
      title: 'Find a car by plate number | Cars UA',
      description: 'Enter a Ukrainian plate to see make, model, year, fuel, region and registration history.'
    }
  },
  vin: {
    ua: {
      title: 'Перевірка авто за VIN-кодом | Cars UA',
      description: 'Розшифруйте VIN: марка, модель, рік, країна походження та історія в реєстрі України.'
    },
    ru: {
      title: 'Проверка авто по VIN-коду | Cars UA',
      description: 'Расшифруйте VIN: марка, модель, год, страна происхождения и история в реестре Украины.'
    },
    en: {
      title: 'Check a car by VIN | Cars UA',
      description: 'Decode a VIN: make, model, year, country of origin and history in the Ukrainian registry.'
    }
  },
  'plate-photo': {
    ua: {
      title: 'Пошук авто за фото номера | Cars UA',
      description: 'Сфотографуйте або завантажте фото номерного знака - номер розпізнається просто в браузері.'
    },
    ru: {
      title: 'Поиск авто по фото номера | Cars UA',
      description: 'Сфотографируйте или загрузите фото номерного знака - номер распознаётся прямо в браузере.'
    },
    en: {
      title: 'Find a car from a plate photo | Cars UA',
      description: 'Take or upload a photo of a number plate and it is read right in your browser.'
    }
  },
  'vin-photo': {
    ua: {
      title: 'Розпізнавання VIN за фото | Cars UA',
      description: 'Сфотографуйте VIN на авто чи документі - код розпізнається, і ви одразу бачите дані про авто.'
    },
    ru: {
      title: 'Распознавание VIN по фото | Cars UA',
      description: 'Сфотографируйте VIN на авто или документе - код распознаётся, и вы сразу видите данные об авто.'
    },
    en: {
      title: 'Read a VIN from a photo | Cars UA',
      description: 'Photograph the VIN on a car or a document and see the vehicle data right away.'
    }
  },
  ar: {
    ua: {
      title: 'AR-скан номерів камерою | Cars UA',
      description: 'Наведіть камеру на авто: номерні знаки розпізнаються наживо, а дані зʼявляються поруч.'
    },
    ru: {
      title: 'AR-скан номеров камерой | Cars UA',
      description: 'Наведите камеру на авто: номерные знаки распознаются вживую, а данные появляются рядом.'
    },
    en: {
      title: 'AR plate scanner with your camera | Cars UA',
      description: 'Point your camera at a car: plates are read live and the vehicle data shows up beside them.'
    }
  },
  login: {
    ua: {
      title: 'Вхід в акаунт | Cars UA',
      description: 'Увійдіть через Google, Telegram або email, щоб синхронізувати обране та історію між пристроями.'
    },
    ru: {
      title: 'Вход в аккаунт | Cars UA',
      description:
        'Войдите через Google, Telegram или email, чтобы синхронизировать избранное и историю между устройствами.'
    },
    en: {
      title: 'Sign in to your account | Cars UA',
      description: 'Sign in with Google, Telegram or email to sync favorites and history across your devices.'
    }
  },
  signup: {
    ua: {
      title: 'Створити акаунт | Cars UA',
      description: 'Безкоштовна реєстрація через Google, Telegram або email: обране та історія завжди під рукою.'
    },
    ru: {
      title: 'Создать аккаунт | Cars UA',
      description: 'Бесплатная регистрация через Google, Telegram или email: избранное и история всегда под рукой.'
    },
    en: {
      title: 'Create an account | Cars UA',
      description: 'Sign up free with Google, Telegram or email and keep your favorites and history at hand.'
    }
  },
  logout: {
    ua: {
      title: 'Вихід з акаунта | Cars UA',
      description: 'Підтвердіть вихід з акаунта Cars UA на цьому пристрої.'
    },
    ru: {
      title: 'Выход из аккаунта | Cars UA',
      description: 'Подтвердите выход из аккаунта Cars UA на этом устройстве.'
    },
    en: {
      title: 'Sign out of your account | Cars UA',
      description: 'Confirm that you want to sign out of Cars UA on this device.'
    }
  }
}

const REGISTRY_NOTE: Record<Lang, string> = {
  ua: 'Дані з державного реєстру транспортних засобів.',
  ru: 'Данные из государственного реестра транспортных средств.',
  en: 'Data from the state open vehicle registry.'
}

const OTHER_SOURCES_NOTE: Record<Lang, string> = {
  ua: 'Немає в державному реєстрі, дані з інших відкритих джерел (розшук, аукціони).',
  ru: 'Нет в государственном реестре, данные из других открытых источников (розыск, аукционы).',
  en: 'Not in the state registry; data from other open sources (wanted lists, auctions).'
}

const UNKNOWN_VEHICLE: Record<Lang, string> = { ua: 'авто', ru: 'авто', en: 'vehicle' }

/** Vehicle type (`VehicleKind`) as a card / description label, for plates found only in the wanted lists or auction lots. */
export const KIND_LABEL: Record<VehicleKind, Record<Lang, string>> = {
  passenger: { ua: 'Легковий', ru: 'Легковой', en: 'Passenger car' },
  truck: { ua: 'Вантажний', ru: 'Грузовой', en: 'Truck' },
  bus: { ua: 'Автобус', ru: 'Автобус', en: 'Bus' },
  motorcycle: { ua: 'Мотоцикл', ru: 'Мотоцикл', en: 'Motorcycle' },
  moped: { ua: 'Мопед', ru: 'Мопед', en: 'Moped' },
  trailer: { ua: 'Причіп', ru: 'Прицеп', en: 'Trailer' },
  semiTrailer: { ua: 'Напівпричіп', ru: 'Полуприцеп', en: 'Semi-trailer' },
  quad: { ua: 'Квадроцикл', ru: 'Квадроцикл', en: 'Quad bike' },
  tricycle: { ua: 'Трицикл', ru: 'Трицикл', en: 'Tricycle' },
  motoTricycle: { ua: 'Мототрицикл', ru: 'Мототрицикл', en: 'Motor tricycle' },
  specialized: { ua: 'Спеціалізований', ru: 'Специализированный', en: 'Specialized vehicle' },
  special: { ua: 'Спеціальний', ru: 'Специальный', en: 'Special vehicle' },
  undetermined: { ua: 'Не визначено', ru: 'Не определено', en: 'Undetermined' }
}

const VALUE_NOTE: Record<Lang, (range: string) => string> = {
  ua: range =>
    `Орієнтовна вартість в ЄС: ${range}. Груба оцінка від нової ціни в Нідерландах, не ринкова ціна в Україні.`,
  ru: range =>
    `Ориентировочная стоимость в ЕС: ${range}. Грубая оценка от новой цены в Нидерландах, не рыночная цена в Украине.`,
  en: range => `Estimated EU value: ${range}. A rough estimate from the Dutch new price, not a Ukrainian market price.`
}

/** `?section=value` share link: the plate text with the estimated-value range put first. */
export function valuePageText(lang: Lang, base: PageText, lowEur: number, highEur: number): PageText {
  const fmt = (n: number): string => n.toLocaleString('en-US')
  // `LANGS.includes` guard: an unknown key would call `undefined(...)` (CodeQL js/unvalidated-dynamic-method-call, CWE-754).
  return {
    title: base.title,
    description: `${VALUE_NOTE[LANGS.includes(lang) ? lang : DEFAULT_LANG](`~€${fmt(lowEur)}–${fmt(highEur)}`)} ${base.description}`
  }
}

/** Per `?section=` share target: the label added to the title and the lead sentence of the description (ua / ru / en). */
const SECTION_TEXT: Record<string, Record<Lang, [label: string, lead: string]>> = {
  verification: {
    ua: ['Перевірка', 'Перевірка авто за відкритими базами.'],
    ru: ['Проверка', 'Проверка авто по открытым базам.'],
    en: ['Verification', 'Vehicle checks against open databases.']
  },
  basic: {
    ua: ['Основні дані', 'Основні дані з реєстру.'],
    ru: ['Основные данные', 'Основные данные из реестра.'],
    en: ['Basic data', 'Basic registry data.']
  },
  history: {
    ua: ['Історія реєстрацій', 'Історія реєстрацій авто.'],
    ru: ['История регистраций', 'История регистраций авто.'],
    en: ['Registration history', 'Registration history of the vehicle.']
  },
  specs: {
    ua: ['Характеристики', 'Технічні характеристики авто.'],
    ru: ['Характеристики', 'Технические характеристики авто.'],
    en: ['Specifications', 'Technical specifications of the vehicle.']
  },
  engines: {
    ua: ['Двигуни', 'Двигуни та комплектації моделі.'],
    ru: ['Двигатели', 'Двигатели и комплектации модели.'],
    en: ['Engines', 'Engines and trims of the model.']
  },
  size: {
    ua: ['Розміри', 'Розміри та маса авто.'],
    ru: ['Размеры', 'Размеры и масса авто.'],
    en: ['Dimensions', 'Dimensions and weight of the vehicle.']
  },
  recalls: {
    ua: ['Відкликання', 'Сервісні кампанії та відкликання моделі.'],
    ru: ['Отзывы', 'Сервисные кампании и отзывы модели.'],
    en: ['Recalls', 'Safety recalls for the model.']
  },
  faults: {
    ua: ['Типові поломки', 'Типові несправності моделі.'],
    ru: ['Типичные поломки', 'Типичные неисправности модели.'],
    en: ['Common faults', 'Common faults of the model.']
  },
  electric: {
    ua: ['Електромобіль', 'Дані про батарею та запас ходу.'],
    ru: ['Электромобиль', 'Данные о батарее и запасе хода.'],
    en: ['Electric', 'Battery and range data.']
  },
  value: {
    ua: ['Вартість', 'Орієнтовна вартість авто.'],
    ru: ['Стоимость', 'Ориентировочная стоимость авто.'],
    en: ['Value', 'Estimated value of the vehicle.']
  },
  vin: {
    ua: ['VIN', 'Розшифровка VIN-коду.'],
    ru: ['VIN', 'Расшифровка VIN-кода.'],
    en: ['VIN', 'VIN decoding.']
  },
  emissions: {
    ua: ['Викиди', 'Витрата пального та викиди CO2.'],
    ru: ['Выбросы', 'Расход топлива и выбросы CO2.'],
    en: ['Emissions', 'Fuel use and CO2 emissions.']
  },
  ratings: {
    ua: ['Рейтинги безпеки', 'Краш-тести та рейтинги безпеки.'],
    ru: ['Рейтинги безопасности', 'Краш-тесты и рейтинги безопасности.'],
    en: ['Safety ratings', 'Crash tests and safety ratings.']
  },
  nearby: {
    ua: ['Авто поруч', 'Схожі авто в тому ж регіоні.'],
    ru: ['Авто рядом', 'Похожие авто в том же регионе.'],
    en: ['Nearby cars', 'Similar cars in the same region.']
  },
  reviews: {
    ua: ['Відгуки', 'Відгуки власників про модель.'],
    ru: ['Отзывы', 'Отзывы владельцев о модели.'],
    en: ['Reviews', 'Owner reviews of the model.']
  },
  videos: {
    ua: ['Відеоогляди', 'Відеоогляди моделі.'],
    ru: ['Видеообзоры', 'Видеообзоры модели.'],
    en: ['Video reviews', 'Video reviews of the model.']
  },
  wiki: {
    ua: ['Про модель', 'Стаття про модель з Вікіпедії.'],
    ru: ['О модели', 'Статья о модели из Википедии.'],
    en: ['About the model', 'Wikipedia article about the model.']
  },
  photos: {
    ua: ['Фото', 'Фото моделі.'],
    ru: ['Фото', 'Фото модели.'],
    en: ['Photos', 'Photos of the model.']
  },
  model3d: {
    ua: ['3D-модель', '3D-модель авто.'],
    ru: ['3D-модель', '3D-модель авто.'],
    en: ['3D model', '3D model of the vehicle.']
  },
  model360: {
    ua: ['Огляд 360°', 'Огляд авто на 360°.'],
    ru: ['Обзор 360°', 'Обзор авто на 360°.'],
    en: ['360° view', '360° view of the vehicle.']
  },
  race: {
    ua: ['Гонка', 'Порівняйте розгін двох авто.'],
    ru: ['Гонка', 'Сравните разгон двух авто.'],
    en: ['Race', 'Compare the acceleration of two cars.']
  },
  ar: {
    ua: ['AR-режим', 'Авто в доповненій реальності.'],
    ru: ['AR-режим', 'Авто в дополненной реальности.'],
    en: ['AR view', 'The vehicle in augmented reality.']
  },
  news: {
    ua: ['Новини', 'Новини про модель.'],
    ru: ['Новости', 'Новости о модели.'],
    en: ['News', 'News about the model.']
  },
  social: {
    ua: ['Соцмережі', 'Згадки моделі в соцмережах.'],
    ru: ['Соцсети', 'Упоминания модели в соцсетях.'],
    en: ['Social', 'Mentions of the model on social media.']
  },
  stock: {
    ua: ['Наявність', 'Наявність схожих авто на ринку.'],
    ru: ['Наличие', 'Наличие похожих авто на рынке.'],
    en: ['In stock', 'Similar cars available on the market.']
  },
  shares: {
    ua: ['Акції', 'Ціна акцій виробника марки.'],
    ru: ['Акции', 'Цена акций производителя марки.'],
    en: ['Share price', 'Share price of the make’s maker.']
  },
  auctions: {
    ua: ['Аукціони', 'Аукціонні лоти та ціни.'],
    ru: ['Аукционы', 'Аукционные лоты и цены.'],
    en: ['Auctions', 'Auction lots and prices.']
  },
  origin: {
    ua: ['Походження', 'Країна походження та імпорт авто.'],
    ru: ['Происхождение', 'Страна происхождения и импорт авто.'],
    en: ['Origin', 'Country of origin and import of the vehicle.']
  },
  assists: {
    ua: ['Системи допомоги', 'Системи допомоги водієві.'],
    ru: ['Системы помощи', 'Системы помощи водителю.'],
    en: ['Driver assists', 'Driver assistance systems.']
  },
  'ua-auctions': {
    ua: ['Українські аукціони', 'Лоти СЕТАМ і Prozorro.Продажів з цим номером або VIN.'],
    ru: ['Украинские аукционы', 'Лоты СЕТАМ и Prozorro.Продажи с этим номером или VIN.'],
    en: ['Ukrainian auctions', 'SETAM and Prozorro.Sale auction lots with this plate or VIN.']
  },
  wanted: {
    ua: ['Розшук', 'Перевірка за базою розшуку.'],
    ru: ['Розыск', 'Проверка по базе розыска.'],
    en: ['Wanted', 'Check against the wanted-vehicles list.']
  }
}

/** `?section=<other>` share link: the section name in the title, a one-line lead in the description. Unknown section = unchanged. */
/** A `?section=` id that gets its own preview text (`value` included), so its link is a distinct page for unfurlers. */
export const isShareSection = (section: string | undefined): section is string =>
  !!section && (section === 'value' || Object.hasOwn(SECTION_TEXT, section))

export function sectionPageText(lang: Lang, base: PageText, section: string | undefined): PageText {
  const text = section && Object.hasOwn(SECTION_TEXT, section) ? SECTION_TEXT[section]?.[lang] : undefined
  if (!text) return base
  const [label, lead] = text
  return { title: `${base.title} - ${label}`, description: `${lead} ${base.description}` }
}

type Facts = {
  value: string
  car: string | null
  year: string | null
  extra: Array<string | null | undefined>
  /** Base car of an upfitter code (\`Hyundai I30\`): the description says "на базі ...". */
  base?: string | null
  /** Family name of a bus code (`Еталон`), Ukrainian in every language: the description quotes it after the car. */
  nickname?: string | null
}

const BASED_ON: Record<Lang, string> = { ua: 'на базі', ru: 'на базе', en: 'based on' }

/** Title/description for a plate or VIN page — "Cars UA - AA1234BB - Toyota Camry 2015". */
export function vehiclePageText(lang: Lang, f: Facts, kind: 'plate' | 'vin' | 'other'): PageText {
  const year = f.year ? ` ${f.year}` : ''
  const named = f.car && f.nickname ? `${f.car} «${f.nickname}»` : f.car
  const car = named && f.base ? `${named} ${BASED_ON[lang]} ${f.base}` : named
  const facts = [car, f.year, ...f.extra].filter(Boolean).join(', ')
  const note =
    kind === 'other'
      ? OTHER_SOURCES_NOTE[lang]
      : kind === 'vin'
        ? `${REGISTRY_NOTE[lang]} NHTSA vPIC.`
        : REGISTRY_NOTE[lang]
  return {
    title: `${SITE_NAME} - ${f.value} - ${f.car ?? UNKNOWN_VEHICLE[lang]}${year}`,
    description: `${kind === 'vin' ? 'VIN ' : ''}${f.value}${facts ? `: ${facts}` : ''}. ${note}`
  }
}

/** `/<plate>?p=<token>` of an expired, deleted or unknown shared photo: neutral text, never the plate. */
export const SHARE_EXPIRED_PAGE: Record<Lang, PageText> = {
  ua: {
    title: `${SITE_NAME} - посилання застаріло`,
    description: 'Це посилання на фото більше не діє: власник видалив його або минув строк (7 днів).'
  },
  ru: {
    title: `${SITE_NAME} - ссылка устарела`,
    description: 'Эта ссылка на фото больше не действует: владелец удалил его или прошёл срок (7 дней).'
  },
  en: {
    title: `${SITE_NAME} - link expired`,
    description: 'This photo link no longer works: the owner deleted it or its 7 days are up.'
  }
}

const SHARE_PHOTO_TEXT: Record<
  Lang,
  { locale: string; title: (plate: string) => string; note: (until: string) => string }
> = {
  ua: {
    locale: 'uk-UA',
    title: plate => `${SITE_NAME} - фото авто ${plate}`,
    note: until =>
      `Фото за приватним посиланням: обличчя розмито, номери розпізнано. Посилання діє до ${until}. Відкрийте, щоб побачити дані за номером.`
  },
  ru: {
    locale: 'ru-RU',
    title: plate => `${SITE_NAME} - фото авто ${plate}`,
    note: until =>
      `Фото по приватной ссылке: лица размыты, номера распознаны. Ссылка действует до ${until}. Откройте, чтобы увидеть данные по номеру.`
  },
  en: {
    locale: 'en-GB',
    title: plate => `${SITE_NAME} - car photo ${plate}`,
    note: until =>
      `Photo shared by private link: faces blurred, plates recognized. The link works until ${until}. Open it to see the vehicle data for the plate.`
  }
}

/** Title + description of a shared photo link: the plate preview text (if the plate is known) plus a note about the photo and the expiry date. */
export function sharedPhotoText(
  lang: Lang,
  plate: string,
  expiresAt: Date,
  preview: { title: string; description: string } | null
): PageText {
  const t = SHARE_PHOTO_TEXT[lang]
  const until = expiresAt.toLocaleDateString(t.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Kyiv'
  })
  return {
    title: preview?.title ?? t.title(plate),
    description: [preview?.description, t.note(until)].filter(Boolean).join(' ')
  }
}
