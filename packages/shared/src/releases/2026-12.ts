import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2026-12: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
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
