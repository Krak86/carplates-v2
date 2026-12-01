import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2026-12: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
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
