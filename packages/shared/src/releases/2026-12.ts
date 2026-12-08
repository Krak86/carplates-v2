import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2026-12: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
  {
    date: '2026-12-08',
    version: 'v2.1735',
    items: [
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
