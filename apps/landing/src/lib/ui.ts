import { HREFLANG, type Locale } from './locales.ts'

/** The landing's own interface strings (not CMS content). UI text uses "-", never an em dash. */
const uk = {
  siteName: 'Cars UA',
  tagline: 'Автопарк України у відкритих даних',
  homeTitle: 'Cars UA - автопарк України у відкритих даних',
  homeDescription:
    'Які марки та моделі їздять в Україні, скільки авто в кожній області та що про це розповідають дані держреєстру. Пошук авто за номером або VIN на carsua.app.',
  heroTitle: 'Автопарк України у відкритих даних',
  heroLead:
    'Марки, моделі, пальне та походження авто за областями: цифри з відкритого реєстру транспортних засобів, без персональних даних.',
  ctaLookup: 'Перевірити авто за номером або VIN',
  navStories: 'Історії',
  navBrands: 'Марки',
  navRegions: 'Області',
  navArticles: 'Статті',
  navApp: 'Пошук авто',
  language: 'Мова',
  skipToContent: 'До змісту',
  storiesTitle: 'Історії з даних',
  storiesIntro: 'Короткі матеріали про марки та області на основі реєстру.',
  storiesEmpty: 'Історії з даних з’являться тут, щойно їх буде опубліковано.',
  articlesTitle: 'Статті',
  articlesIntro: 'Посібники та пояснення про авто в Україні.',
  readMore: 'Читати',
  published: 'Опубліковано',
  updated: 'Оновлено',
  brandsTitle: 'Найпоширеніші марки',
  brandsIntro: 'Марки з найбільшою кількістю легковиків на дорогах України.',
  brandsEmpty: 'Дані про марки зараз недоступні.',
  regionsTitle: 'Автопарк за областями',
  regionsIntro: 'Скільки легковиків зареєстровано за кодом кожної області та які марки там найпоширеніші.',
  regionsEmpty: 'Дані про області зараз недоступні.',
  faqTitle: 'Часті питання',
  cars: 'авто',
  carsOnRoad: 'Легковиків на дорогах',
  modelsCount: 'Моделей зі сторінкою',
  models: 'Найпоширеніші моделі',
  years: 'роки випуску',
  topBrands: 'Найпоширеніші марки',
  topModels: 'Найпоширеніші моделі',
  fuels: 'Пальне',
  origins: 'Країна походження марки',
  fleet: 'Легковиків в області',
  share: 'частка',
  openInApp: 'Повна сторінка на carsua.app',
  relatedStories: 'Історії з цієї теми',
  breadcrumbHome: 'Головна',
  chartTitle: 'Скільки легковиків у найбільших марок',
  chartCountLabel: 'Показати марок',
  chartCaption: 'Легковики на дорогах України за маркою',
  dataSource: 'Джерело: відкритий реєстр транспортних засобів (data.gov.ua). Персональних даних немає.',
  notFoundTitle: 'Сторінку не знайдено',
  notFoundLead: 'Такої сторінки немає. Почніть з головної.',
  fuelNames: {
    petrol: 'Бензин',
    diesel: 'Дизель',
    electric: 'Електро',
    hybrid: 'Гібрид',
    gas: 'Газ',
    hydrogen: 'Водень'
  } as Readonly<Record<string, string>>
}

export type Ui = typeof uk

const ru: Ui = {
  siteName: 'Cars UA',
  tagline: 'Автопарк Украины в открытых данных',
  homeTitle: 'Cars UA - автопарк Украины в открытых данных',
  homeDescription:
    'Какие марки и модели ездят в Украине, сколько авто в каждой области и что об этом рассказывают данные госреестра. Поиск авто по номеру или VIN на carsua.app.',
  heroTitle: 'Автопарк Украины в открытых данных',
  heroLead:
    'Марки, модели, топливо и происхождение авто по областям: цифры из открытого реестра транспортных средств, без персональных данных.',
  ctaLookup: 'Проверить авто по номеру или VIN',
  navStories: 'Истории',
  navBrands: 'Марки',
  navRegions: 'Области',
  navArticles: 'Статьи',
  navApp: 'Поиск авто',
  language: 'Язык',
  skipToContent: 'К содержимому',
  storiesTitle: 'Истории из данных',
  storiesIntro: 'Короткие материалы о марках и областях на основе реестра.',
  storiesEmpty: 'Истории из данных появятся здесь, как только их опубликуют.',
  articlesTitle: 'Статьи',
  articlesIntro: 'Руководства и объяснения об авто в Украине.',
  readMore: 'Читать',
  published: 'Опубликовано',
  updated: 'Обновлено',
  brandsTitle: 'Самые распространённые марки',
  brandsIntro: 'Марки с наибольшим количеством легковых авто на дорогах Украины.',
  brandsEmpty: 'Данные о марках сейчас недоступны.',
  regionsTitle: 'Автопарк по областям',
  regionsIntro:
    'Сколько легковых авто зарегистрировано по коду каждой области и какие марки там самые распространённые.',
  regionsEmpty: 'Данные об областях сейчас недоступны.',
  faqTitle: 'Частые вопросы',
  cars: 'авто',
  carsOnRoad: 'Легковых авто на дорогах',
  modelsCount: 'Моделей со страницей',
  models: 'Самые распространённые модели',
  years: 'годы выпуска',
  topBrands: 'Самые распространённые марки',
  topModels: 'Самые распространённые модели',
  fuels: 'Топливо',
  origins: 'Страна происхождения марки',
  fleet: 'Легковых авто в области',
  share: 'доля',
  openInApp: 'Полная страница на carsua.app',
  relatedStories: 'Истории по этой теме',
  breadcrumbHome: 'Главная',
  chartTitle: 'Сколько легковых авто у крупнейших марок',
  chartCountLabel: 'Показать марок',
  chartCaption: 'Легковые авто на дорогах Украины по марке',
  dataSource: 'Источник: открытый реестр транспортных средств (data.gov.ua). Персональных данных нет.',
  notFoundTitle: 'Страница не найдена',
  notFoundLead: 'Такой страницы нет. Начните с главной.',
  fuelNames: {
    petrol: 'Бензин',
    diesel: 'Дизель',
    electric: 'Электро',
    hybrid: 'Гибрид',
    gas: 'Газ',
    hydrogen: 'Водород'
  }
}

const en: Ui = {
  siteName: 'Cars UA',
  tagline: 'Ukraine’s car fleet in open data',
  homeTitle: 'Cars UA - Ukraine’s car fleet in open data',
  homeDescription:
    'Which makes and models drive in Ukraine, how many cars each region has, and what the state registry data says. Look up a car by plate or VIN on carsua.app.',
  heroTitle: 'Ukraine’s car fleet in open data',
  heroLead:
    'Makes, models, fuel and origin of cars by region: figures from the open vehicle registry, with no personal data.',
  ctaLookup: 'Look up a car by plate or VIN',
  navStories: 'Stories',
  navBrands: 'Makes',
  navRegions: 'Regions',
  navArticles: 'Articles',
  navApp: 'Car lookup',
  language: 'Language',
  skipToContent: 'Skip to content',
  storiesTitle: 'Data stories',
  storiesIntro: 'Short pieces about makes and regions, built on the registry.',
  storiesEmpty: 'Data stories will appear here as soon as they are published.',
  articlesTitle: 'Articles',
  articlesIntro: 'Guides and explainers about cars in Ukraine.',
  readMore: 'Read',
  published: 'Published',
  updated: 'Updated',
  brandsTitle: 'The biggest makes',
  brandsIntro: 'The makes with the most passenger cars on Ukrainian roads.',
  brandsEmpty: 'Make data is not available right now.',
  regionsTitle: 'The fleet by region',
  regionsIntro: 'How many passenger cars are registered under each region’s plate code, and which makes lead there.',
  regionsEmpty: 'Region data is not available right now.',
  faqTitle: 'Frequently asked questions',
  cars: 'cars',
  carsOnRoad: 'Passenger cars on the road',
  modelsCount: 'Models with a page',
  models: 'The biggest models',
  years: 'model years',
  topBrands: 'The biggest makes',
  topModels: 'The biggest models',
  fuels: 'Fuel',
  origins: 'Make home country',
  fleet: 'Passenger cars in the region',
  share: 'share',
  openInApp: 'Full page on carsua.app',
  relatedStories: 'Stories on this topic',
  breadcrumbHome: 'Home',
  chartTitle: 'How many passenger cars the biggest makes have',
  chartCountLabel: 'Makes shown',
  chartCaption: 'Passenger cars on Ukrainian roads by make',
  dataSource: 'Source: the open vehicle registry (data.gov.ua). No personal data.',
  notFoundTitle: 'Page not found',
  notFoundLead: 'There is no such page. Start from the home page.',
  fuelNames: {
    petrol: 'Petrol',
    diesel: 'Diesel',
    electric: 'Electric',
    hybrid: 'Hybrid',
    gas: 'Gas',
    hydrogen: 'Hydrogen'
  }
}

const UI: Readonly<Record<Locale, Ui>> = { uk, ru, en }

export function ui(locale: Locale): Ui {
  return UI[locale]
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(HREFLANG[locale]).format(value)
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(HREFLANG[locale], {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(iso))
}

/** Percent with one decimal, in the locale: `12,3 %`. */
export function formatShare(part: number, whole: number, locale: Locale): string {
  if (whole <= 0) return ''
  return new Intl.NumberFormat(HREFLANG[locale], { style: 'percent', maximumFractionDigits: 1 }).format(part / whole)
}
