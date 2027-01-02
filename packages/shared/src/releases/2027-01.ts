import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2027-01: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
  {
    date: '2027-01-02',
    version: 'v2.2278',
    items: [
      item(
        'improved',
        'Стрічка новинок: посилання внизу сайту та коротка інструкція на сторінці «Що нового»',
        'Лента новинок: ссылка внизу сайта и краткая инструкция на странице «Что нового»',
        'News feed: a link at the bottom of the site and short instructions on the What’s new page'
      ),
      item(
        'improved',
        'Мапа районів: пошук району за назвою',
        'Карта районов: поиск района по названию',
        'Raion map: search for a raion by name'
      ),
      item(
        'new',
        'Статистика, мапа: рівень районів - легкові авто за адресою реєстрації, топ моделі, паливо, аварійні ділянки та аукціони по кожному району',
        'Статистика, карта: уровень районов - легковые авто по адресу регистрации, топ модели, топливо, аварийные участки и аукционы по каждому району',
        'Statistics map: a raion level - passenger cars by registration address, with top models, fuel, hazardous road sections and auctions for each raion'
      )
    ]
  },
  {
    date: '2027-01-01',
    version: 'v2.2262',
    items: [
      item(
        'improved',
        'Сторінка «Про проєкт»: додано пробіг від продавця, відкликання в історії, витрату в місті та за містом, назви автобусів і лічильники; уточнено описи джерел',
        'Страница «О проекте»: добавлены пробег от продавца, отзывы в истории, расход в городе и за городом, названия автобусов и счётчики; уточнены описания источников',
        "About page: added the seller's mileage check, recalls in the history, city and highway consumption, bus family names and the counters; source descriptions updated"
      ),
      item(
        'data',
        'З’явилися фото для українських автобусів і вантажівок (БАЗ, Богдан, Ataman, Рута, МАЗ), а хибні знімки прибрано',
        'Появились фото украинских автобусов и грузовиков (БАЗ, Богдан, Ataman, Рута, МАЗ), а ошибочные снимки убраны',
        'Photos added for Ukrainian buses and trucks (BAZ, Bogdan, Ataman, Ruta, MAZ), and wrong pictures removed'
      ),
      item(
        'new',
        'Витрата пального в місті та за містом: позначка на картці авто, коли є схожі машини з тим самим пальним і двигуном (за тестом EPA, США)',
        'Расход топлива в городе и за городом: отметка на карточке авто, когда есть похожие машины с тем же топливом и двигателем (по тесту EPA, США)',
        'City and highway fuel consumption: a chip on the car card when there are similar cars with the same fuel and engine (US EPA test)'
      ),
      item(
        'new',
        'Atom-стрічка сайту /feed.xml: нові можливості та довідники у вашому рідері, окрема стрічка для кожної мови',
        'Atom-лента сайта /feed.xml: новые возможности и справочники в вашем ридере, отдельная лента для каждого языка',
        'Site Atom feed at /feed.xml: new features and guides in your feed reader, one feed per language'
      ),
      item(
        'new',
        'Історія авто: у хронології з’явилися датовані відкликання для цієї моделі (ЄС, США, Канада); коли їх багато, вони згруповані за роками',
        'История авто: в хронологии появились датированные отзывы для этой модели (ЕС, США, Канада); когда их много, они сгруппированы по годам',
        'Car history: the timeline now shows dated recalls for this model (EU, US, Canada), grouped by year when there are many'
      ),
      item(
        'new',
        'Головна сторінка: рядок із кількістю записів реєстру, джерел даних і тим, по який місяць є дані',
        'Главная страница: строка с числом записей реестра, источников данных и тем, по какой месяц есть данные',
        'Home page: one line with the number of registry records and data sources, and the month the data runs up to'
      ),
      item(
        'new',
        'Пробіг: введіть число від продавця й побачите, чи воно нижче, в межах чи вище типового для моделі та віку (за техоглядами у Фінляндії)',
        'Пробег: введите число от продавца и увидите, ниже, в пределах или выше оно типичного для модели и возраста (по техосмотрам в Финляндии)',
        "Mileage: enter the seller's number to see whether it is below, within or above what is typical for the model and age (inspections in Finland)"
      ),
      item(
        'fix',
        'Прибрано службову розмітку з технічних даних і описів із Вікіпедії',
        'Убрана служебная разметка из технических данных и описаний из Википедии',
        'Removed stray markup from Wikipedia specifications and descriptions'
      ),
      item(
        'improved',
        'Сторінка «Функції»: у розділі «Що далі» лишилося тільки те, чого ще немає',
        'Страница «Функции»: в разделе «Что дальше» осталось только то, чего ещё нет',
        'Features page: "What\'s next" now lists only what is not built yet'
      ),
      item(
        'data',
        'Для вантажівки МАЗ-4370 з’явилися технічні дані з Вікіпедії',
        'Для грузовика МАЗ-4370 появились технические данные из Википедии',
        'The MAZ-4370 truck now has specifications from Wikipedia'
      ),
      item(
        'improved',
        'Прев’ю посилання на український автобус тепер містить сімейну назву моделі, як-от «Еталон»',
        'Превью ссылки на украинский автобус теперь содержит семейное название модели, например «Эталон»',
        'A shared link to a Ukrainian bus now shows the family name of the model, such as "Etalon"'
      ),
      item(
        'new',
        'Українські автобуси: на картці тепер видно сімейну назву моделі, як-от «Еталон», «Дельфін» чи «Волошка»',
        'Украинские автобусы: на карточке теперь видно семейное название модели, например «Эталон», «Дельфин» или «Волошка»',
        'Ukrainian buses: the card now shows the family name of the model, such as "Etalon", "Delfin" or "Voloshka"'
      ),
      item(
        'fix',
        'Текст із Вікіпедії тепер з’являється для моделей, записаних у реєстрі лише кодом (наприклад, БАЗ А079.14)',
        'Текст из Википедии теперь появляется для моделей, записанных в реестре только кодом (например, БАЗ А079.14)',
        'The Wikipedia text now appears for models the registry lists only by a code (for example BAZ A079.14)'
      ),
      item(
        'fix',
        'Сайт більше не відкривається порожньою сторінкою після оновлення',
        'Сайт больше не открывается пустой страницей после обновления',
        'The site no longer opens as a blank page after an update'
      ),
      item(
        'new',
        'Ігри: у розділі «Грати деінде» з’явилася «Колія 67» - вантажівки та позашляховики в багнюці (відкривається в новій вкладці)',
        'Игры: в разделе «Играть в другом месте» появилась «Колея 67» - грузовики и внедорожники в грязи (открывается в новой вкладке)',
        'Games: "Play elsewhere" now has Koleya 67 - trucks and off-roaders in the mud (opens in a new tab)'
      ),
      item(
        'fix',
        'Числа та слова узгоджуються правильно («26 рядків», а не «26 рядка»), хоч би якою була мова браузера',
        'Числа и слова на украинском согласуются правильно при любом языке браузера',
        'Ukrainian counts now use the right word form whatever the browser language is'
      ),
      item(
        'fix',
        'Порівняння авто: на телефоні довгі назви показників більше не наїжджають на значення',
        'Сравнение авто: на телефоне длинные названия показателей больше не наезжают на значения',
        'Compare: on a phone long measure names no longer overlap the values'
      )
    ]
  }
]
