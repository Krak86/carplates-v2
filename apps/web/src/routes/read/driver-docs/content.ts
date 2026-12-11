import type { DocKind } from '@/routes/fun-cards/types'
import type { L10n } from '@/routes/read/types'

// Facts below come from the sources in `SOURCES` and are dated. The copy describes fields in words only (no reproduced official
// blank), never quotes fees, deadlines or validity periods (they change) and always says to check the ГСЦ / МВС pages.

export type Fact = { id: string; title: L10n; text: L10n }
export type Source = { href: string; title: L10n; note: L10n }
export type OutLink = { href: string; label: L10n }

export type Section = {
  id: 'carry' | 'licence' | 'registration' | 'policy' | 'other'
  title: L10n
  intro: L10n
  facts: Fact[]
  links?: OutLink[]
  /** The fun-card generator that matches this section (`/fun-cards?doc=`). */
  fun?: DocKind
}

export const SECTION_IDS = ['carry', 'licence', 'registration', 'policy', 'other', 'sources'] as const

export const SECTION_LABELS: Record<(typeof SECTION_IDS)[number], L10n> = {
  carry: { ua: 'Що возити з собою', ru: 'Что возить с собой', en: 'What to carry' },
  licence: { ua: 'Посвідчення водія', ru: 'Водительское удостоверение', en: 'Driving licence' },
  registration: { ua: 'Свідоцтво про реєстрацію', ru: 'Свидетельство о регистрации', en: 'Registration certificate' },
  policy: { ua: 'Поліс ОСЦПВ', ru: 'Полис ОСГПО', en: 'Liability policy' },
  other: { ua: 'Інші папери', ru: 'Другие бумаги', en: 'Other papers' },
  sources: { ua: 'Джерела', ru: 'Источники', en: 'Sources' }
}

export const FUN_LABEL: L10n = {
  ua: 'Зробити фан-картку',
  ru: 'Сделать фан-карточку',
  en: 'Make a fun card'
}

export const FUN_NOTE: L10n = {
  ua: 'Жартівлива картка завжди з водяним знаком «ЗРАЗОК» і не є документом.',
  ru: 'Шуточная карточка всегда с водяным знаком «ОБРАЗЕЦ» и не является документом.',
  en: 'The novelty card always carries a SPECIMEN watermark and is not a document.'
}

export const RULES_CHANGE: L10n = {
  ua: 'Правила змінюються: цей огляд - не юридична консультація й не замінює актуальні вимоги. Перед поїздкою чи оформленням звіряйтеся зі сторінками ГСЦ МВС і текстом ПДР.',
  ru: 'Правила меняются: этот обзор - не юридическая консультация и не заменяет актуальные требования. Перед поездкой или оформлением сверяйтесь со страницами ГСЦ МВД и текстом ПДД.',
  en: 'Rules change: this overview is not legal advice and does not replace the current requirements. Before a trip or an application, check the HSC (ГСЦ МВС) pages and the text of the Traffic Rules.'
}

export const SECTIONS: Section[] = [
  {
    id: 'carry',
    title: SECTION_LABELS.carry,
    intro: {
      ua: 'Правила дорожнього руху (ПДР, п. 2.1) називають документи, які водій має при собі та передає на вимогу поліцейського. Це три речі, і кожна має свій розділ нижче.',
      ru: 'Правила дорожного движения (ПДД, п. 2.1) называют документы, которые водитель имеет при себе и передаёт по требованию полицейского. Это три вещи, и у каждой свой раздел ниже.',
      en: 'The Traffic Rules (ПДР, clause 2.1) name the documents a driver carries and hands over when a police officer asks. There are three, and each has its own section below.'
    },
    facts: [
      {
        id: 'three',
        title: { ua: 'Три документи', ru: 'Три документа', en: 'The three documents' },
        text: {
          ua: 'Посвідчення водія потрібної категорії; свідоцтво про реєстрацію транспортного засобу; чинний поліс обов’язкового страхування цивільно-правової відповідальності (ОСЦПВ).',
          ru: 'Водительское удостоверение нужной категории; свидетельство о регистрации транспортного средства; действующий полис обязательного страхования гражданско-правовой ответственности (ОСГПО).',
          en: 'A driving licence of the right category; the vehicle registration certificate; a valid compulsory third-party liability policy (ОСЦПВ).'
        }
      },
      {
        id: 'diia',
        title: { ua: 'Дія та електронні копії', ru: 'Дия и электронные копии', en: 'Diia and digital copies' },
        text: {
          ua: 'Цифрові версії посвідчення та свідоцтва в застосунку Дія й «Кабінеті водія» прирівняні до пластикових, а поліс перевіряється за базою МТСБУ. Якщо документ не відображається в застосунку, потрібен фізичний; чи достатньо телефона саме у вашій ситуації - дивіться чинні правила, а за кордоном потрібні паперові або пластикові документи.',
          ru: 'Цифровые версии удостоверения и свидетельства в приложении Дия и «Кабинете водителя» приравнены к пластиковым, а полис проверяется по базе МТСБУ. Если документ не отображается в приложении, нужен физический; достаточно ли телефона именно в вашей ситуации - смотрите действующие правила, а за границей нужны бумажные или пластиковые документы.',
          en: 'The digital licence and registration certificate in the Diia app and the “Driver’s cabinet” are treated like the plastic ones, and a policy is checked in the MTSBU database. If a document does not show in the app, the physical one is needed; whether a phone is enough in your situation depends on the current rules, and abroad you need the paper or plastic documents.'
        }
      }
    ]
  },
  {
    id: 'licence',
    title: SECTION_LABELS.licence,
    intro: {
      ua: 'Посвідчення водія - пластикова картка формату ID-1 (як банківська). Вона підтверджує право керувати транспортом тих категорій, що вписані в неї, і діє, поки не минув вказаний на ній термін.',
      ru: 'Водительское удостоверение - пластиковая карточка формата ID-1 (как банковская). Она подтверждает право управлять транспортом тех категорий, которые в неё вписаны, и действует, пока не истёк указанный на ней срок.',
      en: 'The driving licence is a plastic card in the ID-1 format (the size of a bank card). It shows the right to drive the categories entered on it and is valid until the date printed on it.'
    },
    facts: [
      {
        id: 'fields',
        title: { ua: 'Що на картці', ru: 'Что на карточке', en: 'What is on the card' },
        text: {
          ua: 'Прізвище та ім’я українською й латиницею, дата й місце народження, дата видачі, дата закінчення, орган, що видав, номер документа, фото та підпис власника, а на звороті - таблиця категорій з датами їх відкриття й обмеженнями.',
          ru: 'Фамилия и имя на украинском и латиницей, дата и место рождения, дата выдачи, дата окончания, выдавший орган, номер документа, фото и подпись владельца, а на обороте - таблица категорий с датами их открытия и ограничениями.',
          en: 'Surname and given name in Ukrainian and Latin letters, date and place of birth, issue and expiry dates, the issuing authority, the document number, the holder’s photo and signature, and on the back a table of categories with the date each was opened and any restrictions.'
        }
      },
      {
        id: 'categories',
        title: { ua: 'Категорії', ru: 'Категории', en: 'Categories' },
        text: {
          ua: 'A1 і A - мотоцикли (A1 - легші); B1 - квадроцикли й подібні; B - легкові авто до 3,5 т і до 8 місць пасажирів; C1 і C - вантажні понад 3,5 т (C1 - від 3,5 до 7,5 т, C - понад 7,5 т); D1 і D - автобуси (D1 - малі, 9-16 місць); BE, C1E, CE, D1E, DE - те саме з причепом; T - трамваї й тролейбуси. Точні межі за масою й потужністю беріть із чинних правил.',
          ru: 'A1 и A - мотоциклы (A1 - легче); B1 - квадроциклы и подобные; B - легковые авто до 3,5 т и до 8 мест пассажиров; C1 и C - грузовые свыше 3,5 т (C1 - от 3,5 до 7,5 т, C - свыше 7,5 т); D1 и D - автобусы (D1 - малые, 9-16 мест); BE, C1E, CE, D1E, DE - то же с прицепом; T - трамваи и троллейбусы. Точные границы по массе и мощности берите из действующих правил.',
          en: 'A1 and A - motorcycles (A1 is the lighter one); B1 - quadricycles and similar; B - cars up to 3.5 t and up to 8 passenger seats; C1 and C - trucks over 3.5 t (C1 from 3.5 to 7.5 t, C over 7.5 t); D1 and D - buses (D1 the small ones, 9 to 16 seats); BE, C1E, CE, D1E, DE - the same with a trailer; T - trams and trolleybuses. Take the exact weight and power limits from the current rules.'
        }
      },
      {
        id: 'international',
        title: { ua: 'Міжнародне посвідчення', ru: 'Международное удостоверение', en: 'International licence' },
        text: {
          ua: 'Міжнародне водійське посвідчення - окрема книжечка з перекладом даних кількома мовами, що діє лише разом із національним. Де воно потрібне й де вистачає звичайного посвідчення, залежить від країни; оформлення - у сервісних центрах МВС.',
          ru: 'Международное водительское удостоверение - отдельная книжечка с переводом данных на несколько языков, которая действует только вместе с национальным. Где оно нужно и где хватает обычного удостоверения, зависит от страны; оформление - в сервисных центрах МВД.',
          en: 'The international driving permit is a separate booklet that translates the data into several languages and is valid only together with the national licence. Where it is needed and where the ordinary licence is enough depends on the country; it is issued at the MIA service centres.'
        }
      }
    ],
    fun: 'licence'
  },
  {
    id: 'registration',
    title: SECTION_LABELS.registration,
    intro: {
      ua: 'Свідоцтво про реєстрацію транспортного засобу (в побуті - техпаспорт) теж пластикова картка ID-1. Воно прив’язане до авто, а не до водія: описує машину й тримача документа.',
      ru: 'Свидетельство о регистрации транспортного средства (в быту - техпаспорт) тоже пластиковая карточка ID-1. Оно привязано к авто, а не к водителю: описывает машину и держателя документа.',
      en: 'The vehicle registration certificate (colloquially the техпаспорт) is also a plastic ID-1 card. It belongs to the car, not to the driver: it describes the machine and the holder of the document.'
    },
    facts: [
      {
        id: 'fields',
        title: { ua: 'Що в ньому записано', ru: 'Что в нём записано', en: 'What it records' },
        text: {
          ua: 'Номерний знак, VIN, марка, модель і тип кузова, рік випуску, колір, паливо, об’єм двигуна, повна й власна маса, кількість місць, дані власника чи користувача, дата реєстрації та підрозділ, що її провів.',
          ru: 'Номерной знак, VIN, марка, модель и тип кузова, год выпуска, цвет, топливо, объём двигателя, полная и собственная масса, число мест, данные владельца или пользователя, дата регистрации и подразделение, которое её провело.',
          en: 'The plate, the VIN, make, model and body type, year of manufacture, colour, fuel, engine capacity, gross and unladen mass, number of seats, the owner’s or user’s details, the registration date and the unit that registered the car.'
        }
      },
      {
        id: 'temporary',
        title: { ua: 'Тимчасовий талон', ru: 'Временный талон', en: 'Temporary coupon' },
        text: {
          ua: 'Тимчасовий реєстраційний талон - паперовий документ на обмежений час, наприклад для щойно придбаного чи ввезеного авто. Строк і умови дивіться в ГСЦ.',
          ru: 'Временный регистрационный талон - бумажный документ на ограниченное время, например для только что купленного или ввезённого авто. Срок и условия смотрите в ГСЦ.',
          en: 'A temporary registration coupon is a paper document for a limited time, for example for a car just bought or imported. See the HSC for the term and the conditions.'
        }
      },
      {
        id: 'plate',
        title: { ua: 'Без номерного знака', ru: 'Без номерного знака', en: 'Without a plate' },
        text: {
          ua: 'У частини нових записів реєстру номерного знака немає, і авто ідентифікується за VIN. Як це влаштовано, описано в гіді про VIN.',
          ru: 'В части новых записей реестра номерного знака нет, и авто идентифицируется по VIN. Как это устроено, описано в гиде о VIN.',
          en: 'Some new registry records have no plate, and the car is identified by its VIN. The VIN guide explains how that works.'
        }
      }
    ],
    fun: 'registration'
  },
  {
    id: 'policy',
    title: SECTION_LABELS.policy,
    intro: {
      ua: 'ОСЦПВ покриває шкоду, яку ви завдасте іншим на дорозі. Сьогодні поліс - це запис в електронній базі Моторного (транспортного) страхового бюро України (МТСБУ), а не лише аркуш паперу.',
      ru: 'ОСГПО покрывает вред, который вы причините другим на дороге. Сегодня полис - это запись в электронной базе Моторного (транспортного) страхового бюро Украины (МТСБУ), а не только лист бумаги.',
      en: 'The ОСЦПВ policy covers the harm you cause to others on the road. Today a policy is a record in the electronic database of the Motor (Transport) Insurance Bureau of Ukraine (МТСБУ), not only a sheet of paper.'
    },
    facts: [
      {
        id: 'fields',
        title: { ua: 'Що в полісі', ru: 'Что в полисе', en: 'What a policy shows' },
        text: {
          ua: 'Номер і серія, страховик, страхувальник, марка й номерний знак чи VIN авто, строк дії та ліміти відповідальності.',
          ru: 'Номер и серия, страховщик, страхователь, марка и номерной знак или VIN авто, срок действия и лимиты ответственности.',
          en: 'The number and series, the insurer, the policyholder, the make and the plate or VIN of the car, the period of cover and the liability limits.'
        }
      },
      {
        id: 'check',
        title: { ua: 'Як перевірити', ru: 'Как проверить', en: 'How to check one' },
        text: {
          ua: 'Чинність поліса видно в базі МТСБУ за номерним знаком, VIN чи номером поліса, тож перевірка не потребує самого аркуша. Користуйтеся офіційним сайтом бюро.',
          ru: 'Действие полиса видно в базе МТСБУ по номерному знаку, VIN или номеру полиса, так что для проверки не нужен сам лист. Пользуйтесь официальным сайтом бюро.',
          en: 'A policy’s validity shows in the MTSBU database by plate, VIN or policy number, so the check does not need the sheet itself. Use the bureau’s official site.'
        }
      },
      {
        id: 'green',
        title: { ua: 'Зелена карта', ru: 'Зелёная карта', en: 'Green Card' },
        text: {
          ua: 'Для поїздок за кордон діє окремий документ - «Зелена карта» міжнародного страхування. Вона не замінює ОСЦПВ в Україні й навпаки.',
          ru: 'Для поездок за границу действует отдельный документ - «Зелёная карта» международного страхования. Она не заменяет ОСГПО в Украине и наоборот.',
          en: 'For trips abroad there is a separate document, the Green Card of international insurance. It does not replace the ОСЦПВ in Ukraine, nor the other way round.'
        }
      }
    ],
    links: [
      {
        href: 'https://www.mtsbu.ua/',
        label: { ua: 'Сайт МТСБУ', ru: 'Сайт МТСБУ', en: 'MTSBU website' }
      }
    ],
    fun: 'policy'
  },
  {
    id: 'other',
    title: SECTION_LABELS.other,
    intro: {
      ua: 'Не лише ці три. Залежно від ситуації вам можуть знадобитися й інші папери - вони не входять до фан-карток.',
      ru: 'Не только эти три. В зависимости от ситуации вам могут понадобиться и другие бумаги - они не входят в фан-карточки.',
      en: 'Not only those three. Depending on the situation you may need other papers too; they are not part of the fun cards.'
    },
    facts: [
      {
        id: 'poa',
        title: { ua: 'Довіреність', ru: 'Доверенность', en: 'Power of attorney' },
        text: {
          ua: 'Якщо ви їздите на авто, що вам не належить, можуть знадобитися документи на право користування ним. Вимоги й форми змінювалися, тому уточнюйте їх до поїздки.',
          ru: 'Если вы ездите на чужом авто, могут понадобиться документы на право пользования им. Требования и формы менялись, поэтому уточняйте их до поездки.',
          en: 'If you drive a car that is not yours, you may need papers that give you the right to use it. The requirements and forms have changed, so check them before the trip.'
        }
      },
      {
        id: 'medical',
        title: { ua: 'Медична довідка', ru: 'Медицинская справка', en: 'Medical certificate' },
        text: {
          ua: 'Для отримання чи обміну посвідчення потрібна медична довідка встановленої форми. Номер форми й порядок видачі змінювалися (раніше її знали як 083/о), тому актуальні вимоги уточнюйте в МОЗ чи медзакладі. Довідку видає медичний заклад, а не сервісний центр.',
          ru: 'Для получения или обмена удостоверения нужна медицинская справка установленной формы. Номер формы и порядок выдачи менялись (раньше её знали как 083/о), поэтому актуальные требования уточняйте в МОЗ или медучреждении. Справку выдаёт медицинское учреждение, а не сервисный центр.',
          en: 'To get or exchange a licence you need a medical certificate of the set form. The form number and the procedure have changed (it used to be known as 083/о), so check the current requirements with the Ministry of Health or the clinic. A medical facility issues it, not a service centre.'
        }
      },
      {
        id: 'inspection',
        title: { ua: 'Технічний контроль і дозволи', ru: 'Техконтроль и разрешения', en: 'Inspection and permits' },
        text: {
          ua: 'Для частини транспорту потрібен технічний контроль, а для негабаритних чи небезпечних вантажів - спеціальні дозволи. Це окремі правила, яких цей огляд не описує.',
          ru: 'Для части транспорта нужен технический контроль, а для негабаритных или опасных грузов - специальные разрешения. Это отдельные правила, которые этот обзор не описывает.',
          en: 'Some vehicles need a technical inspection, and oversize or dangerous loads need special permits. Those are separate rules this overview does not cover.'
        }
      }
    ]
  }
]

export const SOURCES_NOTE: L10n = {
  ua: 'Усі твердження - з наведених сторінок, на дату перевірки; ми не гарантуємо, що вони досі чинні.',
  ru: 'Все утверждения - из приведённых страниц, на дату проверки; мы не гарантируем, что они до сих пор действуют.',
  en: 'Every statement comes from these pages as of the check date; we cannot promise they are still current.'
}

export const SOURCES: Source[] = [
  {
    href: 'https://zakon.rada.gov.ua/laws/show/1306-2001-%D0%BF',
    title: { ua: 'Правила дорожнього руху', ru: 'Правила дорожного движения', en: 'Traffic Rules (ПДР)' },
    note: {
      ua: 'постанова КМУ №1306 від 10.10.2001, п. 2.1; перевірено 11.12.2026',
      ru: 'постановление КМУ №1306 от 10.10.2001, п. 2.1; проверено 11.12.2026',
      en: 'Cabinet resolution No. 1306 of 10 Oct 2001, clause 2.1; checked 11 Dec 2026'
    }
  },
  {
    href: 'https://zakon.rada.gov.ua/laws/show/844-2020-%D0%BF',
    title: {
      ua: 'Постанова КМУ про зразки документів водія й транспортного засобу',
      ru: 'Постановление КМУ об образцах документов водителя и транспортного средства',
      en: 'Cabinet resolution on the driver and vehicle document formats'
    },
    note: {
      ua: 'КМУ №844 від 16.09.2020; перевірено 11.12.2026',
      ru: 'КМУ №844 от 16.09.2020; проверено 11.12.2026',
      en: 'Cabinet resolution No. 844 of 16 Sep 2020; checked 11 Dec 2026'
    }
  },
  {
    href: 'https://hsc.gov.ua/',
    title: {
      ua: 'Головний сервісний центр МВС',
      ru: 'Главный сервисный центр МВД',
      en: 'Main Service Centre of the MIA (ГСЦ)'
    },
    note: {
      ua: 'категорії, посвідчення, реєстрація; перевірено 11.12.2026',
      ru: 'категории, удостоверения, регистрация; проверено 11.12.2026',
      en: 'categories, licences, registration; checked 11 Dec 2026'
    }
  },
  {
    href: 'https://www.mtsbu.ua/',
    title: { ua: 'МТСБУ', ru: 'МТСБУ', en: 'MTSBU' },
    note: {
      ua: 'ОСЦПВ, база полісів, Зелена карта; перевірено 11.12.2026',
      ru: 'ОСГПО, база полисов, Зелёная карта; проверено 11.12.2026',
      en: 'ОСЦПВ, the policy database, the Green Card; checked 11 Dec 2026'
    }
  },
  {
    href: 'https://diia.gov.ua/',
    title: { ua: 'Дія', ru: 'Дия', en: 'Diia' },
    note: {
      ua: 'цифрові документи водія; перевірено 11.12.2026',
      ru: 'цифровые документы водителя; проверено 11.12.2026',
      en: 'digital driver documents; checked 11 Dec 2026'
    }
  }
]
