import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2026-12: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
  {
    date: '2026-12-31',
    version: 'v2.2219',
    items: [
      item(
        'improved',
        'Жартівливі картки: на телефоні поруч із вибором тла видно маленький перегляд фото, а поки тло замінюється - індикатор завантаження',
        'Шуточные карточки: на телефоне рядом с выбором фона видно маленький предпросмотр фото, а пока фон заменяется - индикатор загрузки',
        'Fun cards: on a phone a small preview of the photo now sits next to the background choice, and a spinner shows while the background is being replaced'
      ),
      item(
        'improved',
        'Порівняння авто: перше авто ліворуч, друге праворуч у всіх блоках, а замість смуг діапазонів - типове значення та "від - до"',
        'Сравнение авто: первое авто слева, второе справа во всех блоках, а вместо полос диапазонов - типичное значение и "от - до"',
        'Compare: the first car is on the left and the second on the right in every block, and the range tracks are now a typical value with "from - to"'
      ),
      item(
        'improved',
        'Поле пошуку: поки воно порожнє, мікрофон стоїть біля правого краю, а підказка має більше місця',
        'Поле поиска: пока оно пустое, микрофон стоит у правого края, а подсказке достаётся больше места',
        'Search field: while it is empty the microphone sits at the right edge, leaving more room for the placeholder'
      ),
      item(
        'improved',
        'Відкликання та скарги власників у США тепер відкриваються одразу й не зникають, коли сервер NHTSA не відповідає',
        'Отзывные кампании и жалобы владельцев в США теперь открываются сразу и не пропадают, когда сервер NHTSA не отвечает',
        'US recalls and owner complaints now open at once and no longer disappear when the NHTSA server is not answering'
      ),
      item(
        'improved',
        'Адмін-панель: графіки сервера показують значення під курсором, блоки шляху запиту стали кольоровими й відкривають свій контейнер, а смуги підписані',
        'Админ-панель: графики сервера показывают значение под курсором, блоки пути запроса стали цветными и открывают свой контейнер, а полосы подписаны',
        'Admin page: server charts show the value under the pointer, request path blocks are coloured and open their container, and the bars are captioned'
      ),
      item(
        'improved',
        'Адмін-панель: біля кожного зовнішнього сервісу пояснено, де і навіщо він використовується та з якими контейнерами пов’язаний',
        'Админ-панель: у каждого внешнего сервиса объяснено, где и зачем он используется и с какими контейнерами связан',
        'Admin page: each external service now says where and why it is used and which containers relate to it'
      ),
      item(
        'improved',
        'Асистент: на запитання про краш-тести, паливо, ДТП, тривоги, розшук, аукціони чи розмитнення дає посилання на відповідну сторінку',
        'Ассистент: на вопросы о краш-тестах, топливе, ДТП, тревогах, розыске, аукционах или растаможке даёт ссылку на соответствующую страницу',
        'Assistant: questions about crash tests, fuel, road crashes, air raid alerts, wanted vehicles, auctions or customs get a link to the matching page'
      ),
      item(
        'new',
        'Жартівливі картки: тло фото можна замінити на біле, сіре або блакитне. Обробка відбувається на вашому пристрої',
        'Шуточные карточки: фон фото можно заменить на белый, серый или голубой. Обработка происходит на вашем устройстве',
        'Fun cards: the photo background can be replaced with white, grey or light blue. It is processed on your device'
      ),
      item(
        'new',
        'Нова сторінка «ШІ та моделі» (/ai): які нейромережі та ШІ-сервіси працюють на сайті, де вони працюють і для яких функцій',
        'Новая страница «ИИ и модели» (/ai): какие нейросети и ИИ-сервисы работают на сайте, где они работают и для каких функций',
        'New "AI and models" page (/ai): which neural models and AI services the site runs, where they run and for which features'
      ),
      item(
        'new',
        'Жартівливі картки: на завантаженому фото знаходяться всі обличчя - натисніть потрібне, щоб обрізати фото по ньому. Додано кнопку «Автоколір», теплоту й насиченість. Усе відбувається на вашому пристрої',
        'Шуточные карточки: на загруженном фото находятся все лица - нажмите нужное, чтобы обрезать фото по нему. Добавлены кнопка «Автоцвет», теплота и насыщенность. Всё происходит на вашем устройстве',
        'Fun cards: every face in an uploaded photo is found - click one to crop to it. Added an Auto colour button, warmth and saturation. It all happens on your device'
      ),
      item(
        'improved',
        'Якщо номер продиктовано з пропущеною чи зайвою літерою, під «Нічого не знайдено» пропонуються схожі номери',
        'Если номер продиктован с пропущенной или лишней буквой, под «Ничего не найдено» предлагаются похожие номера',
        'When a dictated plate has a letter missing or repeated, similar plates are suggested under "Nothing found"'
      ),
      item(
        'new',
        'Пошук голосом: кнопка з мікрофоном у полі пошуку записує ваші слова і вписує їх у поле. Аудіо обробляється на нашому сервері й не зберігається',
        'Поиск голосом: кнопка с микрофоном в поле поиска записывает ваши слова и вписывает их в поле. Аудио обрабатывается на нашем сервере и не сохраняется',
        'Voice search: the microphone button in the search field writes what you say into it. The audio is processed on our own server and not kept'
      ),
      item(
        'new',
        'Помічника можна запитати голосом: натисніть мікрофон поруч із кнопкою «Надіслати» і скажіть запитання - воно надішлеться саме',
        'Помощника можно спросить голосом: нажмите микрофон рядом с кнопкой «Отправить» и произнесите вопрос - он отправится сам',
        'You can ask the assistant by voice: press the microphone next to Send and say your question - it is sent by itself'
      ),
      item(
        'new',
        'Відповідь помічника можна прослухати: кнопка «Послухати» під відповіддю читає її голосом вашого пристрою (якщо він має голос для цієї мови)',
        'Ответ помощника можно прослушать: кнопка «Послушать» под ответом читает его голосом вашего устройства (если у него есть голос для этого языка)',
        'You can listen to the assistant: the Listen button under a reply reads it with your device’s voice (if it has one for that language)'
      ),
      item(
        'improved',
        'Партнерський портал: після входу видно ваш аватар і email',
        'Партнёрский портал: после входа видны ваш аватар и email',
        'Partner portal: your avatar and email are shown once you sign in'
      ),
      item(
        'improved',
        'Для адміністраторів: на сторінці /admin видно стан і подробиці всіх контейнерів сервера, а кожна картка застосунку має опис',
        'Для администраторов: на странице /admin видны состояние и подробности всех контейнеров сервера, а у каждой карточки приложения есть описание',
        'For administrators: /admin shows the status and details of every server container, and each app card has a description'
      ),
      item(
        'improved',
        'Сторінка «Про проєкт»: у списку функцій додано MCP-сервер, а в джерелах - моделі розпізнавання мовлення та сервіси моніторингу',
        'Страница «О проекте»: в список функций добавлен MCP-сервер, а в источники - модели распознавания речи и сервисы мониторинга',
        'The About page: the MCP server is in the feature list, and the sources now include the speech models and monitoring services'
      ),
      item(
        'fix',
        'Каталог авто: під час завантаження сторінки марки чи моделі більше не миготить неоформлений текст',
        'Каталог авто: при загрузке страницы марки или модели больше не мелькает неоформленный текст',
        'Car catalog: make and model pages no longer flash unstyled text while loading'
      )
    ]
  },
  {
    date: '2026-12-29',
    version: 'v2.2176',
    items: [
      item(
        'improved',
        'ШІ-чат: повідомлення вгорі називає нашу власну модель поряд із Google Gemini, а коли приєднується другий помічник, «?» є біля обох',
        'ИИ-чат: сообщение вверху называет нашу собственную модель рядом с Google Gemini, а когда присоединяется второй помощник, «?» есть у обоих',
        'AI chat: the notice at the top names our own model next to Google Gemini, and when a second assistant joins, both keep their "?"'
      ),
      item(
        'new',
        'Партнерський портал carsua.app/partners: увійдіть і створіть API-ключ для своїх інтеграцій - з вищими лімітами на публічному API та MCP і графіком використання по днях',
        'Партнёрский портал carsua.app/partners: войдите и создайте API-ключ для своих интеграций - с более высокими лимитами на публичном API и MCP и графиком использования по дням',
        'Partner portal at carsua.app/partners: sign in and create an API key for your integrations - higher limits on the public API and MCP, and a day-by-day usage chart'
      ),
      item(
        'improved',
        'Конфіденційність: описано, які дані зберігаються про API-ключі, та два cookie партнерського порталу',
        'Конфиденциальность: описано, какие данные хранятся об API-ключах, и два cookie партнёрского портала',
        'Privacy: what is stored about API keys, and the two cookies of the partner portal'
      )
    ]
  },
  {
    date: '2026-12-28',
    version: 'v2.2153',
    items: [
      item(
        'new',
        'ШІ-чат: частину запитань тепер обробляє наша власна модель на нашому сервері. Під відповіддю видно, хто відповів («локальна» чи «хмара»), а коли розмову передано далі, у чаті з’являється другий помічник',
        'ИИ-чат: часть вопросов теперь обрабатывает наша собственная модель на нашем сервере. Под ответом видно, кто ответил («локальная» или «облако»), а когда разговор передан дальше, в чате появляется второй помощник',
        'AI chat: some questions are now handled by our own model on our server. Each answer shows who replied (Local or Cloud), and when the conversation is passed on, a second assistant joins the chat'
      ),
      item(
        'new',
        'Плагін Carsua для WordPress: перевірка за номером чи VIN і марки авто за областями для сайтів партнерів - демо на wp.carsua.app',
        'Плагин Carsua для WordPress: проверка по номеру или VIN и марки авто по областям для сайтов партнёров - демо на wp.carsua.app',
        'Carsua plugin for WordPress: a plate or VIN check and car brands by region for partner sites - demo at wp.carsua.app'
      ),
      item(
        'improved',
        'Сторінка «Про проєкт»: додано плагін WordPress і нові джерела - Gemma, llama.cpp, Next.js та WordPress',
        'Страница «О проекте»: добавлены плагин WordPress и новые источники - Gemma, llama.cpp, Next.js и WordPress',
        'The About page: the WordPress plugin and new sources - Gemma, llama.cpp, Next.js and WordPress'
      ),
      item(
        'fix',
        'ШІ-чат: коли локальна модель відповідає, що не має інформації, запитання переходить далі; у довідці пояснено, що таке відкликання авто',
        'ИИ-чат: когда локальная модель отвечает, что у неё нет информации, вопрос передаётся дальше; в справке объяснено, что такое отзыв авто',
        'AI chat: when the local model replies that it has no information, the question is now passed on; the help explains what a vehicle recall is'
      ),
      item(
        'fix',
        'ШІ-чат: коли відповідає лише наша власна модель, чат більше не пише, що ваш текст отримує Google',
        'ИИ-чат: когда отвечает только наша собственная модель, чат больше не пишет, что ваш текст получает Google',
        'AI chat: when only our own model answers, the chat no longer says that Google receives your text'
      ),
      item(
        'fix',
        'ШІ-чат: локальна модель більше не показує «Немаї відповіді», коли не знає відповіді - такі запитання переходять далі, як і задумано',
        'ИИ-чат: локальная модель больше не показывает «Немаї відповіді», когда не знает ответа - такие вопросы передаются дальше, как и задумано',
        'AI chat: the local model no longer shows a broken "no answer" text when it does not know - such questions are now passed on as intended'
      ),
      item(
        'improved',
        'Для адміністраторів: на сторінці /admin замість емодзі тепер логотипи технологій',
        'Для администраторов: на странице /admin вместо эмодзи теперь логотипы технологий',
        'For administrators: the /admin page cards now show technology logos instead of emojis'
      ),
      item(
        'improved',
        'ШІ-чат: під кожною відповіддю асистента видно, за скільки секунд її отримано',
        'ИИ-чат: под каждым ответом ассистента видно, за сколько секунд он получен',
        'AI chat: each answer from the assistant now shows how many seconds it took'
      )
    ]
  },
  {
    date: '2026-12-27',
    version: 'v2.2118',
    items: [
      item(
        'fix',
        'Для адміністраторів: сторінка /admin більше не прокручується вбік на телефоні',
        'Для администраторов: страница /admin больше не прокручивается вбок на телефоне',
        'For administrators: the /admin page no longer scrolls sideways on a phone'
      )
    ]
  },
  {
    date: '2026-12-26',
    version: 'v2.2115',
    items: [
      item(
        'improved',
        'Для адміністраторів: сторінка /admin і консоль курування посилаються одна на одну',
        'Для администраторов: страница /admin и консоль курирования ссылаются друг на друга',
        'For administrators: the /admin page and the curation console now link to each other'
      )
    ]
  },
  {
    date: '2026-12-23',
    version: 'v2.2103',
    items: [
      item(
        'improved',
        'Гонка: у виборі машини більше немає однакових плиток, а Ford Transit тепер червоний, щоб не плутати його з іншим білим фургоном',
        'Гонка: в выборе машины больше нет одинаковых плиток, а Ford Transit теперь красный, чтобы не путать его с другим белым фургоном',
        'Race: the car picker no longer shows identical tiles, and the Ford Transit is now red so it is not mistaken for the other white van'
      )
    ]
  },
  {
    date: '2026-12-22',
    version: 'v2.2100',
    items: [
      item(
        'fix',
        'Гонка з другим гравцем: машина більше не отримує пошкоджень, коли просто їде за суперником і не торкається його, тож програш без причини зник; удар у зад суперника та бічний дотик рахуються, як і раніше. У гонці тепер завжди ручне керування, без автокруїзу',
        'Гонка с другим игроком: машина больше не получает повреждений, когда просто едет за соперником и не касается его, так что проигрыш без причины исчез; удар в зад сопернику и боковое касание считаются, как раньше. В гонке теперь всегда ручное управление, без автокруиза',
        'Racing another player: your car no longer takes damage just for driving behind the opponent without touching it, so losing for no reason is gone; ramming the car in front and side contact still count as before. A race is now always driven by hand, with no auto cruise'
      ),
      item(
        'improved',
        'Сторінка «Про проєкт»: до джерел додано Vue (з Pinia, Vue Router і TanStack Query) для внутрішньої адмінки контенту та fast-check для тестів, що шукають збої на тисячах згенерованих номерів і VIN',
        'Страница «О проекте»: к источникам добавлены Vue (с Pinia, Vue Router и TanStack Query) для внутренней админки контента и fast-check для тестов, которые ищут сбои на тысячах сгенерированных номеров и VIN',
        'The About page: the sources now list Vue (with Pinia, Vue Router and TanStack Query) for the internal content admin, and fast-check for tests that hunt for failures on thousands of generated plates and VINs'
      )
    ]
  },
  {
    date: '2026-12-21',
    version: 'v2.2068',
    items: [
      item(
        'improved',
        'Пошук за номером: номер, скопійований із чату чи сайту разом з невидимими символами (наприклад, нульової ширини пробілом), тепер знаходиться так само, як і набраний вручну',
        'Поиск по номеру: номер, скопированный из чата или сайта вместе с невидимыми символами (например, пробелом нулевой ширины), теперь находится так же, как и набранный вручную',
        'Plate search: a plate copied from a chat or a web page together with invisible characters (such as a zero-width space) is now found just like one typed by hand'
      ),
      item(
        'improved',
        'Фото для пошуку, поширення й карток: надто мале або надто велике фото тепер відхиляється одразу в браузері з зрозумілим повідомленням, ще до завантаження',
        'Фото для поиска, публикации и карточек: слишком маленькое или слишком большое фото теперь отклоняется сразу в браузере с понятным сообщением, ещё до загрузки',
        'Photos for search, sharing and cards: a photo that is too small or too large is now refused right in the browser with a clear message, before anything is uploaded'
      ),
      item(
        'improved',
        'Сторінка «Про проєкт»: короткий перелік усіх можливостей між вступом і джерелами, опис сайту історій з даних та нові джерела - Astro, Strapi, Cloudflare Pages і R2, Minfin',
        'Страница «О проекте»: краткий перечень всех возможностей между вступлением и источниками, описание сайта историй по данным и новые источники - Astro, Strapi, Cloudflare Pages и R2, Minfin',
        'The About page: a short list of every feature between the intro and the sources, a description of the data stories site, and new sources - Astro, Strapi, Cloudflare Pages and R2, Minfin'
      )
    ]
  },
  {
    date: '2026-12-20',
    version: 'v2.2061',
    items: [
      item(
        'new',
        'Сайт історій з даних data.carsua.app (українською, російською й англійською): статті про авто на цифрах реєстру, сторінки марок із графіком та сторінки областей. Сторінки статичні, швидкі й без cookie; обкладинки завантажуються у розмірі під екран',
        'Сайт историй по данным data.carsua.app (на украинском, русском и английском): статьи об авто на цифрах реестра, страницы марок с графиком и страницы областей. Страницы статичные, быстрые и без cookie; обложки загружаются в размере под экран',
        'A data stories site at data.carsua.app (Ukrainian, Russian and English): articles about cars built on registry figures, brand pages with a chart and region pages. The pages are static, fast and cookie-free, and cover images load at the size your screen needs'
      )
    ]
  },
  {
    date: '2026-12-18',
    version: 'v2.2008',
    items: [
      item(
        'fix',
        'Вкладка, відкрита до оновлення сайту, після оновлення сама перезавантажується один раз, а не ламається на відсутньому файлі сторінки',
        'Вкладка, открытая до обновления сайта, после обновления сама перезагружается один раз, а не ломается на отсутствующем файле страницы',
        'A tab left open across a site update now reloads itself once instead of breaking on a page file that no longer exists'
      ),
      item(
        'fix',
        'Вхід через Telegram: подвійне натискання кнопки під час першого входу більше не дає помилку сервера',
        'Вход через Telegram: двойное нажатие кнопки при первом входе больше не даёт ошибку сервера',
        'Telegram sign-in: a double tap on the button during the first login no longer causes a server error'
      ),
      item(
        'fix',
        "Локальний переклад (OPUS-MT): повторні переклади більше не збільшують використання пам'яті браузером",
        'Локальный перевод (OPUS-MT): повторные переводы больше не увеличивают использование памяти браузером',
        'Local translation (OPUS-MT): repeated translations no longer grow the browser memory use'
      ),
      item(
        'improved',
        'Сторінка переобладнаної моделі в каталозі (наприклад, /cars/sks/rds) показує логотип базового авто замість порожнього квадрата',
        'Страница переоборудованной модели в каталоге (например, /cars/sks/rds) показывает логотип базового авто вместо пустого квадрата',
        'The catalog page of a converted model (for example /cars/sks/rds) shows the base car’s logo instead of an empty square'
      ),
      item(
        'improved',
        'Фото моделі в каталозі: смуга фото не стрибає під час завантаження й займає один рядок, а підказка під фото тепер описує поточний крок замість «повільного з’єднання»',
        'Фото модели в каталоге: полоса фото не прыгает во время загрузки и занимает одну строку, а подсказка под фото теперь описывает текущий шаг вместо «медленного соединения»',
        'Catalog model photos: the photo strip no longer jumps while loading and stays on one line, and the hint under the photos now describes the current step instead of a "slow connection"'
      ),
      item(
        'fix',
        'Чат-асистент на телефоні: вікно чату підлаштовується під видиму частину екрана, коли відкрита клавіатура, і поле вводу не ховається',
        'Чат-ассистент на телефоне: окно чата подстраивается под видимую часть экрана, когда открыта клавиатура, и поле ввода не прячется',
        'Chat assistant on phones: the chat sheet fits the visible part of the screen when the keyboard is open, so the input field no longer hides'
      )
    ]
  },
  {
    date: '2026-12-17',
    version: 'v2.1979',
    items: [
      item(
        'improved',
        'Сторінка «Про проєкт»: короткий опис і повний опис функції «Переобладнані авто (СКС, АП)» та нове джерело - сайт СКС',
        'Страница «О проекте»: краткое и полное описание функции «Переоборудованные авто (СКС, АП)» и новый источник - сайт СКС',
        'The About page: a short and a full description of the "Converted cars (СКС, АП)" feature and a new source, the СКС website'
      ),
      item(
        'improved',
        'Картка авто, переобладнаного СКС чи АП (наприклад, СКС HI30-ПС), показує «на базі HYUNDAI I30» з посиланням на сторінку моделі, а характеристики, фото, рейтинги безпеки, відгуки й відкликання беруться для базового авто',
        'Карточка авто, переоборудованного СКС или АП (например, СКС HI30-ПС), показывает «на базе HYUNDAI I30» со ссылкой на страницу модели, а характеристики, фото, рейтинги безопасности, отзывы и отзывы производителя берутся для базового авто',
        'The card of a car converted by СКС or АП (for example СКС HI30-ПС) shows "based on HYUNDAI I30" linking the model page, and specs, photos, safety ratings, reviews and recalls now come from the base car'
      ),
      item(
        'new',
        'Каталог моделей має сторінки переобладнаних авто СКС (наприклад, /cars/sks/rds) з рядком «на базі …» і посиланням на базову модель; їхні характеристики, фото й відгуки беруться для базового авто',
        'Каталог моделей имеет страницы переоборудованных авто СКС (например, /cars/sks/rds) со строкой «на базе …» и ссылкой на базовую модель; их характеристики, фото и отзывы берутся для базового авто',
        'The model catalog has pages for СКС-converted cars (for example /cars/sks/rds) with a "based on …" line linking the base model; their specs, photos and reviews come from the base car'
      ),
      item(
        'improved',
        'Сторінка моделі в каталозі: якщо для моделі немає окремих фото, показується її загальне фото',
        'Страница модели в каталоге: если для модели нет отдельных фото, показывается её общее фото',
        'Catalog model page: when a model has no photos of its own, its general photo is shown'
      ),
      item(
        'fix',
        'Порівняння: розділювач розміру тепер можна перетягувати пальцем на телефоні',
        'Сравнение: разделитель размера теперь можно перетаскивать пальцем на телефоне',
        'Compare: the size divider can now be dragged by touch on phones'
      )
    ]
  },
  {
    date: '2026-12-16',
    version: 'v2.1953',
    items: [
      item(
        'improved',
        'Розділ відкликань називає країни, дані яких показано (ЄС, США, Канада), просто в заголовку',
        'Раздел отзывных кампаний называет страны, данные которых показаны (ЕС, США, Канада), прямо в заголовке',
        'The Recalls section names the countries it shows (EU, US, Canada) right in its title'
      ),
      item(
        'improved',
        'Сторінка «Порівняння з іншими сервісами» (/alternatives): додано рядки для новіших можливостей',
        'Страница «Сравнение с другими сервисами» (/alternatives): добавлены строки для новых возможностей',
        'The comparison with other services page (/alternatives) has rows for the newer features'
      ),
      item(
        'improved',
        'Об’ємний ефект фото на головній працює швидше там, де є WebGPU, а коли зображення нерухоме, анімація зупиняється й не навантажує пристрій',
        'Объёмный эффект фото на главной работает быстрее там, где есть WebGPU, а когда изображение неподвижно, анимация останавливается и не нагружает устройство',
        'The 3D photo effect on the home page runs faster where WebGPU is available and the animation rests when the image is still, so it no longer loads the device'
      ),
      item(
        'fix',
        'Листи з кодом входу та інші листи більше не можуть надійти двічі, навіть якщо запит повторено',
        'Письма с кодом входа и другие письма больше не могут прийти дважды, даже если запрос повторён',
        'Sign-in code emails and other emails can no longer arrive twice, even if a request is retried'
      )
    ]
  },
  {
    date: '2026-12-15',
    version: 'v2.1934',
    items: [
      item(
        'new',
        'Сторінка VIN підтягує марку, модель і рік зі списку розшуку та українських лотів, а для VIN Польщі й Чехії пропонує посилання на офіційний державний реєстр',
        'Страница VIN подтягивает марку, модель и год из списка розыска и украинских лотов, а для VIN Польши и Чехии предлагает ссылку на официальный государственный реестр',
        'The VIN page fills in make, model and year from the wanted list and Ukrainian auction lots, and for Polish and Czech VINs offers a link to the official national register'
      ),
      item(
        'new',
        'VIN, які не розшифровує NHTSA, тепер розпізнаються за шаблонами, вивченими з реєстру: показуємо марку, модель і рік, коли збігів достатньо',
        'VIN, которые не расшифровывает NHTSA, теперь распознаются по шаблонам, изученным из реестра: показываем марку, модель и год, когда совпадений достаточно',
        'VINs that NHTSA cannot decode are now recognised from patterns learned from the registry: make, model and year are shown when enough records agree'
      ),
      item(
        'new',
        'Сторінка «Стан даних»: картка «Нові джерела» показує, які дані з’явилися цього й минулого тижня',
        'Страница «Состояние данных»: карточка «Новые источники» показывает, какие данные появились на этой и прошлой неделе',
        'The data status page has a "New sources" card showing what data arrived this and last week'
      ),
      item(
        'new',
        'Кнопка «Зберегти як зображення» у блоках реальної витрати та типового пробігу: картка «реально проти паспорта» і «типовий пробіг за рік» для поширення',
        'Кнопка «Сохранить как изображение» в блоках реального расхода и типичного пробега: карточка «реально против паспорта» и «типичный пробег за год» для публикации',
        'A "Save as image" button in the real-world fuel and typical mileage blocks: a shareable "real vs label" and "typical km per year" card'
      ),
      item(
        'new',
        'Чат-асистент і семантичний пошук знають реальну витрату пального моделей та довговічність за даними Фінляндії; MCP-інструмент catalog_model віддає реальну витрату за роками, а в чаті з’явився інструмент «Реальна витрата пального»',
        'Чат-ассистент и семантический поиск знают реальный расход топлива моделей и долговечность по данным Финляндии; MCP-инструмент catalog_model отдаёт реальный расход по годам, а в чате появился инструмент «Реальный расход топлива»',
        'The chat assistant and semantic search now know the real-world fuel use of models and their longevity from Finnish data; the catalog_model MCP tool returns real consumption by year, and the chat has a "Real-world fuel consumption" tool'
      ),
      item(
        'new',
        'Реальна витрата та пробіг на сторінках моделей, у порівнянні, на /fuel і /stats: таблиця реальної витрати за роками реєстрації, пробіг за віком і «ще на дорозі» у Фінляндії, рейтинги найспрагненіших і найдовговічніших моделей, різниця між реальною та паспортною витратою за пальним і марками, частка їзди на електриці у гібридів із підзарядкою, парк Фінляндії поруч з Україною',
        'Реальный расход и пробег на страницах моделей, в сравнении, на /fuel и /stats: таблица реального расхода по годам регистрации, пробег по возрасту и «ещё на дороге» в Финляндии, рейтинги самых прожорливых и самых долговечных моделей, разница между реальным и паспортным расходом по топливу и маркам, доля езды на электричестве у гибридов с подзарядкой, парк Финляндии рядом с Украиной',
        'Real-world consumption and mileage on model pages, in compare, on /fuel and /stats: a table of real consumption by registration year, mileage by age and "still on the road" in Finland, rankings of the thirstiest and longest-living models, the gap between real and official consumption by fuel and brand, the electric share of plug-in hybrids, and the Finnish fleet next to Ukraine'
      ),
      item(
        'new',
        'Реальна витрата пального на сторінці авто (дані ЄС, OBFCM): скільки моделі витрачають у реальній їзді та на скільки це більше за офіційну цифру, а для гібридів із підзарядкою - кВт·год і частка їзди на електриці. Поруч - калькулятор річних витрат: впишіть пробіг і ціну пального, вони зберігаються лише у вашому браузері',
        'Реальный расход топлива на странице авто (данные ЕС, OBFCM): сколько модели расходуют в реальной езде и насколько это больше официальной цифры, а для гибридов с подзарядкой - кВт·ч и доля езды на электричестве. Рядом - калькулятор годовых затрат: впишите пробег и цену топлива, они хранятся только в вашем браузере',
        'Real-world fuel consumption on the car page (EU OBFCM data): what the model really uses and how far that is above the official figure, and for plug-in hybrids the kWh and the share of driving on electricity. A yearly cost calculator sits next to it: enter your distance and fuel price, they stay in your browser only'
      ),
      item(
        'new',
        'Блок «Типовий пробіг (Фінляндія)»: який пробіг мали авто цієї моделі та віку на останньому техогляді у Фінляндії, графік пробігу за віком, скільки авто моделі ще на дорозі за роками, а також кольори й кузови. Це не поточний пробіг вашого авто. Дані Traficom (CC BY 4.0)',
        'Блок «Типичный пробег (Финляндия)»: какой пробег имели авто этой модели и возраста на последнем техосмотре в Финляндии, график пробега по возрасту, сколько авто модели ещё на дороге по годам, а также цвета и кузова. Это не текущий пробег вашего авто. Данные Traficom (CC BY 4.0)',
        'A "Typical mileage (Finland)" block: the odometer reading cars of this model and age had at their last inspection in Finland, a mileage-by-age chart, how many cars of the model are still on the road per year, plus colours and body types. It is not your car\'s current mileage. Data from Traficom (CC BY 4.0)'
      ),
      item(
        'improved',
        'Підказка біля оцінки викидів тепер каже, наскільки реальна витрата схожих авто відрізняється від офіційної; характеристики моделі, якої немає в реєстрі Нідерландів, добираються з реєстру Фінляндії',
        'Подсказка у оценки выбросов теперь говорит, насколько реальный расход похожих авто отличается от официального; характеристики модели, которой нет в реестре Нидерландов, добираются из реестра Финляндии',
        'The emissions score hint now says how far the real-world consumption of similar cars is from the official figure, and specs of a model missing from the Dutch register are filled from the Finnish one'
      ),
      item(
        'improved',
        'Ціни проданих лотів на сторінці авто та моделі: поки вони вантажаться, видно заготовку, потім блок плавно з’являється',
        'Цены проданных лотов на странице авто и модели: пока они грузятся, видна заготовка, затем блок плавно появляется',
        'Sold-lot prices on the car and model pages: a placeholder shows while they load, then the block fades in'
      ),
      item(
        'improved',
        'У листі з одноразовим кодом тепер написано «Ваш код підтвердження», тож поштові застосунки пропонують скопіювати код одним дотиком',
        'В письме с одноразовым кодом теперь написано «Ваш код подтверждения», поэтому почтовые приложения предлагают скопировать код одним касанием',
        'The one-time code email now says "Your verification code", so mail apps offer to copy the code with one tap'
      ),
      item(
        'improved',
        'У заголовках блоків видно країну джерела даних, а «Копіювати все» тепер додає реальну витрату пального й пробіг за даними Фінляндії',
        'В заголовках блоков видна страна источника данных, а «Копировать всё» теперь добавляет реальный расход топлива и пробег по данным Финляндии',
        'Block titles show the source country, and "Copy all info" now includes real-world fuel use and Finnish mileage'
      ),
      item(
        'data',
        'Типові ціни пального в калькуляторі оновлено до середніх по Україні на грудень 2026 (А-95, дизель, ГБО)',
        'Типовые цены топлива в калькуляторе обновлены до средних по Украине на декабрь 2026 (А-95, дизель, ГБО)',
        'The default fuel prices in the calculator are updated to the Ukraine averages for December 2026 (A-95, diesel, LPG)'
      ),
      item(
        'fix',
        'Чат-асистент відповідає простим текстом без markdown-розмітки',
        'Чат-ассистент отвечает простым текстом без markdown-разметки',
        'The chat assistant answers in plain text without markdown'
      )
    ]
  },
  {
    date: '2026-12-14',
    version: 'v2.1910',
    items: [
      item(
        'new',
        'Аналітика з даних реєстру: на сторінці моделі в каталозі - скільки власник тримає авто, чи фігурує модель у розшуку (випадків на 10 000 авто) і за скільки йшли лоти примусових торгів за віком авто; те саме на /stats (вкладка «Володіння»), /wanted (рейтинг) і /auctions. Малі вибірки числа не показують',
        'Аналитика из данных реестра: на странице модели в каталоге - как долго владелец держит авто, фигурирует ли модель в розыске (случаев на 10 000 авто) и за сколько уходили лоты принудительных торгов по возрасту авто; то же на /stats (вкладка «Владение»), /wanted (рейтинг) и /auctions. При малой выборке числа нет',
        'Data insights from the registry: on a catalog model page - how long an owner keeps the car, whether the model shows up on the wanted list (cases per 10 000 cars) and what forced-sale lots fetched by age of the car; the same on /stats (Ownership tab), /wanted (ranking) and /auctions. Small samples show no number'
      ),
      item(
        'new',
        'Чип «Увага» на картці, коли VIN розходиться з власними реєстраціями (марка в префіксі VIN, символ року, кілька марок під одним VIN); підсумки на /stats, вкладка «Походження». Це привід перевірити, а не вердикт',
        'Чип «Внимание» на карточке, когда VIN расходится с собственными регистрациями (марка в префиксе VIN, символ года, несколько марок под одним VIN); итоги на /stats, вкладка «Происхождение». Это повод проверить, а не вердикт',
        'An Attention chip on the card when a VIN disagrees with its own registrations (make in the VIN prefix, year character, several makes under one VIN); totals on /stats, Origin tab. A reason to check, not a verdict'
      ),
      item(
        'improved',
        'Застосунок: поки завантажується нова версія, у кутку з’являється ненав’язлива позначка',
        'Приложение: пока загружается новая версия, в углу появляется ненавязчивая отметка',
        'App: a low-key cue shows in the corner while a new version downloads'
      ),
      item(
        'improved',
        'Для ШІ-агентів (MCP) три нові інструменти: строк володіння, рівень викрадень моделі та ціни примусових торгів. Лише агрегати',
        'Для ИИ-агентов (MCP) три новых инструмента: срок владения, уровень угонов модели и цены принудительных торгов. Только агрегаты',
        'AI agents (MCP) get three new tools: owner holding time, theft rate of a model and forced-sale prices. Aggregates only'
      )
    ]
  },
  {
    date: '2026-12-13',
    version: 'v2.1854',
    items: [
      item(
        'new',
        'Онлайн-перегони: лобі з гравцями онлайн, виклик гравця або запрошення друга за посиланням, тренувальні заїзди проти бота, таблиця позицій, пошкодження й прогрес обох гравців, повернення в середині заїзду та 8-бітна музика з окремим перемикачем',
        'Онлайн-гонки: лобби с игроками онлайн, вызов игрока или приглашение друга по ссылке, тренировочные заезды против бота, таблица позиций, повреждения и прогресс обоих игроков, возвращение в середине заезда и 8-битная музыка с отдельным переключателем',
        'Online races: a lobby with the players online, challenge a player or invite a friend by link, practice races against a bot, standings, damage and progress of both players, rejoin in the middle of a race and 8-bit music with its own switch'
      ),
      item(
        'new',
        'Центр статистики (/statistics): усі сторінки статистики та довідники на їхніх цифрах зі зручними посиланнями в одному місці. На головній під пошуком номера й VIN з’явився блок із переходом до статистики, а в «Про сервіс» - опис усіх статистичних можливостей',
        'Центр статистики (/statistics): все страницы статистики и справочники на их цифрах с удобными ссылками в одном месте. На главной под поиском номера и VIN появился блок с переходом к статистике, а в «О сервисе» - описание всех статистических возможностей',
        'Statistics hub (/statistics): every statistics page and the guides built on its numbers, with handy links, in one place. The home page now has a block under the plate and VIN search that leads to the statistics, and About describes all the statistics features'
      ),
      item(
        'new',
        'Сторінка моделі в каталозі: угорі до чотирьох фото авто від нових випусків до старих. Поки фото вантажаться, видно заготовки, потім вони плавно з’являються; якщо фото немає, показується сіра картка з типом транспорту',
        'Страница модели в каталоге: вверху до четырёх фото авто от новых выпусков к старым. Пока фото грузятся, видны заготовки, затем они плавно появляются; если фото нет, показывается серая карточка с типом транспорта',
        'Catalog model page: up to four photos of the car on top, from the newest model years to the oldest. Placeholders show while they load and the photos fade in; with no photo you get a grey card with the vehicle type'
      ),
      item(
        'improved',
        'Сторінка марки в каталозі: логотип марки в заголовку став набагато більшим',
        'Страница марки в каталоге: логотип марки в заголовке стал намного больше',
        'Catalog make page: the brand logo in the heading is now much bigger'
      ),
      item(
        'improved',
        'Пошук за фото: кроки обробки тепер вирівняні по лівому краю, а під фото видно, за скільки секунд розпізнано номер чи форму авто (якщо результату немає, час не показується)',
        'Поиск по фото: шаги обработки теперь выровнены по левому краю, а под фото видно, за сколько секунд распознан номер или форма авто (если результата нет, время не показывается)',
        'Search by photo: the processing steps are now left-aligned, and under the photo you can see how many seconds the plate or car shape took to recognize (no time is shown when there is no result)'
      )
    ]
  },
  {
    date: '2026-12-12',
    version: 'v2.1848',
    items: [
      item(
        'improved',
        'Пошук за фото: під фото тепер видно кроки обробки (підготовка, завантаження зі смугою, пошук і читання номера, звірка з реєстром) і вони оновлюються наживо',
        'Поиск по фото: под фото теперь видны шаги обработки (подготовка, загрузка с полосой, поиск и чтение номера, сверка с реестром), и они обновляются вживую',
        'Search by photo: the photo now shows the processing steps (preparing, uploading with a progress bar, finding and reading the plate, checking the registry) and they update live'
      ),
      item(
        'new',
        'Експеримент: якщо на фото немає читабельного номера, ми пробуємо вгадати марку й модель авто та показуємо картку-посилання на каталог. Це лише здогад і він часто хибний, тому показується тільки за помітної впевненості',
        'Эксперимент: если на фото нет читаемого номера, мы пробуем угадать марку и модель авто и показываем карточку-ссылку на каталог. Это лишь догадка и она часто неверна, поэтому показывается только при заметной уверенности',
        'Experiment: when a photo has no readable plate, we try to guess the car make and model and show a card linking to the catalogue. It is only a guess and often wrong, so it appears only when the model is fairly sure'
      )
    ]
  },
  {
    date: '2026-12-11',
    version: 'v2.1835',
    items: [
      item(
        'new',
        'Жартівливі картки (/fun-cards): посвідчення водія, техпаспорт і поліс ОСЦПВ з випадковими редагованими даними, вашим фото, експортом у PNG, PDF чи «скан» і режимом «підпиті». На кожній картці завжди є водяний знак «ЗРАЗОК», це не документи; фото лишається на пристрої. Біля номера чи VIN є кнопка «🪪 Жартівливі документи», а ще гід «Документи водія: що возити з собою»',
        'Шуточные карточки (/fun-cards): водительские права, техпаспорт и полис ОСАГО со случайными редактируемыми данными, вашим фото, экспортом в PNG, PDF или «скан» и режимом «подвыпивший». На каждой карточке всегда есть водяной знак «ОБРАЗЕЦ», это не документы; фото остаётся на устройстве. У номера или VIN есть кнопка «🪪 Шуточные документы», а ещё гид «Документы водителя: что возить с собой»',
        'Fun cards (/fun-cards): a driver licence, vehicle registration and MTPL policy with random editable data, your own photo, PNG, PDF or "scan" export and a "drunk" mode. Every card always carries a SPECIMEN watermark and is not a document; the photo stays on your device. A "🪪 Fun docs" chip sits next to a plate or VIN, plus a guide "Driver documents: what to carry"'
      ),
      item(
        'new',
        'Сторінка «ШІ-конектор (MCP)»: як підключити carsua.app до Claude, ChatGPT, Cursor чи VS Code (команди й налаштування для копіювання), що вміє сервер і приклади запитань',
        'Страница «ИИ-коннектор (MCP)»: как подключить carsua.app к Claude, ChatGPT, Cursor или VS Code (команды и настройки для копирования), что умеет сервер и примеры вопросов',
        'An "AI connector (MCP)" page: how to connect carsua.app to Claude, ChatGPT, Cursor or VS Code (copy-ready commands and settings), what the server can do and example questions'
      ),
      item(
        'new',
        'Чат-помічник: історія розмов (до 20, зберігаються лише у вашому браузері), автозбереження, окремі кнопки для підказок і посилань на сторінки; перед відправкою перевіряємо, чи не вводите ви картку, IBAN, телефон чи e-mail',
        'Чат-помощник: история разговоров (до 20, хранятся только в вашем браузере), автосохранение, отдельные кнопки для подсказок и ссылок на страницы; перед отправкой проверяем, не вводите ли вы карту, IBAN, телефон или e-mail',
        'Chat assistant: conversation history (up to 20, kept only in your browser), autosave, separate buttons for suggestions and page links; before sending we check that you are not typing a card, IBAN, phone or e-mail'
      ),
      item(
        'improved',
        "Жартівливі картки: поки ви не завантажили фото, на картці випадковий аватар; тихіші стилі водяного знака, можна сховати напис FUN CARD; картка в режимі «п'яний» не виходить за свою колонку",
        'Шуточные карточки: пока вы не загрузили фото, на карточке случайный аватар; более тихие стили водяного знака, надпись FUN CARD можно скрыть; карточка в режиме «пьяный» не выходит за свою колонку',
        'Fun cards: a random placeholder avatar until you upload a photo; quieter watermark styles, the FUN CARD title can be hidden; the card in drunk mode stays inside its column'
      ),
      item(
        'improved',
        'Гід «Документи водія» (/read/driver-docs): уточнено факти про права, техпаспорт і поліс, перехресні посилання з жартівливими картками',
        'Гид «Документы водителя» (/read/driver-docs): уточнены факты о правах, техпаспорте и полисе, перекрёстные ссылки с шуточными карточками',
        'Driver documents guide (/read/driver-docs): facts about the licence, registration and policy corrected, cross-linked with the fun cards'
      ),
      item(
        'improved',
        'Чат: посилання «Запитати помічника» тепер є і на порожніх сторінках: модель або марку не знайдено в каталозі, історія пошуку порожня',
        'Чат: ссылка «Спросить помощника» теперь есть и на пустых страницах: модель или марка не найдена в каталоге, история поиска пуста',
        'Chat: the "Ask the assistant" link now also appears on empty pages: a model or make missing from the catalog, an empty search history'
      ),
      item(
        'improved',
        'Чат: під кожною відповіддю є 👍 / 👎 (за бажанням з причиною зі списку); зберігається лише оцінка, текст повідомлень - ні',
        'Чат: под каждым ответом есть 👍 / 👎 (по желанию с причиной из списка); сохраняется только оценка, текст сообщений - нет',
        'Chat: every answer has 👍 / 👎 (optionally with a reason from a list); only the rating is stored, never the message text'
      ),
      item(
        'improved',
        'Тривоги: джерело опитується кожні 40 секунд (ліміт джерела - 2 запити на хвилину)',
        'Тревоги: источник опрашивается каждые 40 секунд (лимит источника - 2 запроса в минуту)',
        'Air raid alerts: the source is polled every 40 seconds (the source allows 2 requests a minute)'
      )
    ]
  },
  {
    date: '2026-12-10',
    version: 'v2.1787',
    items: [
      item(
        'new',
        'Чат-помічник (не для ЄС, Великої Британії та Швейцарії): кнопка внизу ліворуч відкриває чат, який відповідає за даними сайту, шукає номер чи VIN, показує статистику й аукціони та дає посилання на джерела. Не вводьте персональні дані: Google може використовувати текст і його можуть читати люди',
        'Чат-помощник (не для ЕС, Великобритании и Швейцарии): кнопка внизу слева открывает чат, который отвечает по данным сайта, ищет номер или VIN, показывает статистику и аукционы и даёт ссылки на источники. Не вводите персональные данные: Google может использовать текст, и его могут читать люди',
        'Chat assistant (not available in the EU, UK and Switzerland): the button at the bottom left opens a chat that answers from the site data, looks up a plate or VIN, shows statistics and auctions and links its sources. Do not enter personal data: Google may use the text and people may read it'
      ),
      item(
        'new',
        'Чат: можна відкрити за посиланням (?chat=1), змінювати ширину вікна, а біля «не знайдено» та результатів пошуку за текстом є посилання «Запитати помічника»',
        'Чат: можно открыть по ссылке (?chat=1), менять ширину окна, а рядом с «не найдено» и результатами поиска по тексту есть ссылка «Спросить помощника»',
        'Chat: opens from a link (?chat=1), the window can be resized, and "Ask the assistant" links sit next to "not found" and text search results'
      ),
      item(
        'improved',
        'Пошук за текстом: зрозуміле повідомлення «зачекайте приблизно 30 с» замість «Запит не вдався», ліміт піднято до 40 запитів на хвилину; «Показати в списку» для відкликання тепер працює з першого кліку',
        'Поиск по тексту: понятное сообщение «подождите примерно 30 с» вместо «Запрос не удался», лимит поднят до 40 запросов в минуту; «Показать в списке» для отзыва теперь работает с первого клика',
        'Search by text: a clear "wait about 30 s" message instead of "Request failed", the limit is raised to 40 requests a minute; "Show in list" for a recall now works on the first click'
      )
    ]
  },
  {
    date: '2026-12-09',
    version: 'v2.1762',
    items: [
      item(
        'new',
        'Пошук за текстом: під час пошуку моделі з пробігом (наприклад «Golf 100 тис гальма» чи «Kia EV6 100k brakes») зверху з’являються картки «Типові несправності» за відкритими даними техогляду MOT у Великій Британії. Це британська статистика, а не українська',
        'Поиск по тексту: при поиске модели с пробегом (например «Golf 100 тыс тормоза» или «Kia EV6 100k brakes») сверху появляются карточки «Типичные неисправности» по открытым данным техосмотра MOT в Великобритании. Это британская статистика, а не украинская',
        'Search by text: when you search a model with a mileage (for example "Golf 100k brakes" or "Kia EV6 100k brakes"), "Common faults" cards from the UK MOT inspection open data appear on top. This is UK statistics, not Ukrainian'
      ),
      item(
        'improved',
        'Типові несправності: усі 313 причин із техогляду MOT тепер мають назви українською та російською, посилання «Перекласти» для них більше не потрібне',
        'Типичные неисправности: все 313 причин из техосмотра MOT теперь имеют названия на украинском и русском, ссылка «Перевести» для них больше не нужна',
        'Common faults: all 313 MOT inspection reasons now have Ukrainian and Russian names, so the "Translate" link is no longer needed for them'
      ),
      item(
        'improved',
        'Пошук за текстом: посилання, яким ділитесь після пошуку за текстом, тепер зберігає сам запит',
        'Поиск по тексту: ссылка, которой вы делитесь после поиска по тексту, теперь сохраняет сам запрос',
        'Search by text: the link you share after a text search now keeps the query'
      ),
      item(
        'fix',
        'Пошук за текстом: українські та російські назви моделей, що звучать інакше за каталожні («Нісан Джук», «Лачетті», «Камрі»), тепер знаходяться; «EV6 100k» більше не читається як пробіг 6 100 тис.',
        'Поиск по тексту: русские и украинские названия моделей, звучащие иначе, чем в каталоге («Нисан Джук», «Лачетти», «Камри»), теперь находятся; «EV6 100k» больше не читается как пробег 6 100 тыс.',
        'Search by text: Ukrainian and Russian model names that sound different from the catalog name ("Нісан Джук", "Лачетті", "Камрі") now resolve; "EV6 100k" is no longer read as a 6,100k mileage'
      )
    ]
  },
  {
    date: '2026-12-08',
    version: 'v2.1735',
    items: [
      item(
        'new',
        'Головне фото авто: можна увімкнути 3D-ефект - рельєф глибини, що слідує за курсором чи нахилом телефона, зі світлом від курсора. За замовчуванням вимкнено; потрібне разове завантаження невеликої моделі',
        'Главное фото авто: можно включить 3D-эффект - рельеф глубины, следующий за курсором или наклоном телефона, со светом от курсора. По умолчанию выключено; нужна разовая загрузка небольшой модели',
        'Hero car photo: you can turn on a 3D effect - a depth relief that follows the pointer or the phone tilt, with a cursor light. Off by default; a small model is downloaded once'
      ),
      item(
        'improved',
        'Пошук за текстом на головній: знайдені моделі, відкликання й сторінки довідки показуються картками з посиланнями',
        'Поиск по тексту на главной: найденные модели, отзывные кампании и страницы справки показываются карточками со ссылками',
        'Search by text on the home page: matching models, recalls and help pages are shown as cards with links'
      ),
      item(
        'fix',
        'Перегляд 360°: на весь екран з’явилася кнопка виходу; заголовок стрічки новин переноситься на вузьких екранах',
        'Просмотр 360°: на весь экран появилась кнопка выхода; заголовок ленты новостей переносится на узких экранах',
        '360° viewer: fullscreen now has an exit button; the news ticker header wraps on narrow screens'
      ),
      item(
        'improved',
        'Сторінка моделі: розділ «Схожі моделі» - найближчі за назвою та описом моделі каталогу, кожна з посиланням на свою сторінку',
        'Страница модели: раздел «Похожие модели» - ближайшие по названию и описанию модели каталога, каждая со ссылкой на свою страницу',
        'Model page: a "Similar models" section lists the catalog models closest in name and description, each linking to its own page'
      ),
      item(
        'improved',
        'Сторінка моделі: у розділі відкликань з’явилося поле «Пошук відкликань» - шукає за змістом серед відкликань ЄС (RDW) і Канади для цієї моделі та може показати знайдене в списку',
        'Страница модели: в разделе отзывов появилось поле «Поиск отзывов» - ищет по смыслу среди отзывов ЕС (RDW) и Канады для этой модели и может показать найденное в списке',
        'Model page: the recalls section has a "Search recalls" field that searches EU (RDW) and Canada recalls for this model by meaning and can jump to the match in the list'
      )
    ]
  },
  {
    date: '2026-12-04',
    version: 'v2.1701',
    items: [
      item(
        'new',
        'Пошук за текстом: у полі пошуку можна ввести модель авто або тему (наприклад «відкликання гальм Golf»), крім номера чи VIN. Покажемо найближчі моделі, відкликання й сторінки довідки. Вільні запитання поки не підтримуються',
        'Поиск по тексту: в поле поиска можно ввести модель авто или тему (например «отзыв тормозов Golf»), кроме номера или VIN. Покажем ближайшие модели, отзывные кампании и страницы справки. Свободные вопросы пока не поддерживаются',
        'Search by text: besides a plate or VIN, the search field accepts a car model or a topic (for example "brake recall Golf"). It shows the closest models, recalls and help pages. Open questions are not supported yet'
      )
    ]
  },
  {
    date: '2026-12-02',
    version: 'v2.1644',
    items: [
      item(
        'improved',
        'Доступність: посилання «Перейти до вмісту», помітний фокус клавіатури, кращі області сторінки та підписи для екранних читалок',
        'Доступность: ссылка «Перейти к содержимому», заметный фокус клавиатуры, лучшие области страницы и подписи для экранных читалок',
        'Accessibility: a "skip to content" link, a clearer keyboard focus, better page landmarks and labels for screen readers'
      ),
      item(
        'new',
        'Пошук за фото: якщо авто на фото явно відрізняється від запису в реєстрі (колір, тип транспорту), з’являється підказка «виглядає інакше - варто перевірити». Вона ловить лише очевидні розбіжності',
        'Поиск по фото: если авто на фото явно отличается от записи в реестре (цвет, тип транспорта), появляется подсказка «выглядит иначе - стоит проверить». Она ловит только очевидные расхождения',
        'Search by photo: when the car in the photo clearly differs from the registry record (colour, vehicle type), a "looks different - worth checking" hint appears. It only catches obvious clashes'
      )
    ]
  },
  {
    date: '2026-12-01',
    version: 'v2.1616',
    items: [
      item(
        'improved',
        'Листи з сайту (щомісячні новини, коди входу, сповіщення) стали ширшими й адаптивними: на телефоні менші поля, а кнопка на всю ширину; угорі тепер логотип «Cars UA» замість звичайного тексту',
        'Письма с сайта (ежемесячные новости, коды входа, уведомления) стали шире и адаптивными: на телефоне меньше поля, а кнопка на всю ширину; вверху теперь логотип «Cars UA» вместо обычного текста',
        'Emails from the site (monthly news, sign-in codes, notices) are now wider and responsive: tighter margins and a full-width button on phones, and a "Cars UA" wordmark at the top instead of plain text'
      ),
      item(
        'improved',
        'Щомісячна розсилка вміє показувати скриншот під новою можливістю',
        'Ежемесячная рассылка умеет показывать скриншот под новой возможностью',
        'The monthly digest can now show a screenshot under a new feature'
      ),
      item(
        'improved',
        'Сторінка «Про сайт»: джерело Resend тепер згадує й щомісячну розсилку, а опис розсилки - вигляд листа',
        'Страница «О сайте»: источник Resend теперь упоминает и ежемесячную рассылку, а описание рассылки - вид письма',
        'The About page: the Resend source now also mentions the monthly digest, and the digest entry describes how the email looks'
      )
    ]
  }
]
