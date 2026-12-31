import type { AdminLinksResponse } from '@carplates/shared'

/**
 * External dashboards for the admin Dashboards tab. Served by `GET /api/admin/links` (admin-only), never shipped in the web bundle.
 * `what` = where the app uses the service and which features it controls; `images` = compose service names (`api` = both colours),
 * empty when no container is involved. `apps/web/.../containers/catalog.test.ts` checks the names.
 */
export const ADMIN_LINKS: AdminLinksResponse['links'] = [
  {
    label: 'Resend - sent emails and delivery logs',
    href: 'https://resend.com/emails',
    icon: '📨',
    what: {
      ua: 'Листи з кодами входу, сповіщення, повідомлення з контактної форми та щомісячний дайджест.',
      ru: 'Письма с кодами входа, уведомления, сообщения из контактной формы и ежемесячный дайджест.',
      en: 'Sign-in code emails, notices, contact form messages and the monthly digest.'
    },
    why: {
      ua: 'Перевірити, чи дійшов лист, коли користувач не може увійти.',
      ru: 'Проверить, дошло ли письмо, когда пользователь не может войти.',
      en: 'To check whether a mail arrived when a user cannot sign in.'
    },
    images: ['api', 'redis']
  },
  {
    label: 'Resend - sending domains and DNS records',
    href: 'https://resend.com/domains',
    icon: '🌐',
    what: {
      ua: 'Домени відправника: листи входу та окремий піддомен для дайджесту (SPF, DKIM, DMARC).',
      ru: 'Домены отправителя: письма входа и отдельный поддомен для дайджеста (SPF, DKIM, DMARC).',
      en: 'Sender domains: sign-in mail and a separate subdomain for the digest (SPF, DKIM, DMARC).'
    },
    why: {
      ua: 'Без підтверджених записів листи потрапляють у спам або не надсилаються.',
      ru: 'Без подтверждённых записей письма попадают в спам или не отправляются.',
      en: 'Without verified records mail lands in spam or is not sent.'
    },
    images: ['api']
  },
  {
    label: 'Resend - API keys',
    href: 'https://resend.com/api-keys',
    icon: '🔑',
    what: {
      ua: 'Ключ RESEND_API_KEY, з яким API надсилає всю пошту.',
      ru: 'Ключ RESEND_API_KEY, с которым API отправляет всю почту.',
      en: 'The RESEND_API_KEY the API sends all mail with.'
    },
    why: {
      ua: 'Перевипустити або відкликати ключ. Після зміни оновити секрет у GitHub і задеплоїти API.',
      ru: 'Перевыпустить или отозвать ключ. После смены обновить секрет в GitHub и задеплоить API.',
      en: 'To rotate or revoke the key. After a change, update the GitHub secret and deploy the API.'
    },
    images: ['api']
  },
  {
    label: 'Cloudflare - dashboard',
    href: 'https://dash.cloudflare.com/',
    icon: '☁️',
    what: {
      ua: 'Уся зона carsua.app: DNS, проксі та кеш, захист від ботів, сертифікат сервера, Access перед адмінками CMS і WordPress. Звідси ж трафік на вкладці «Статистика».',
      ru: 'Вся зона carsua.app: DNS, прокси и кэш, защита от ботов, сертификат сервера, Access перед админками CMS и WordPress. Отсюда же трафик на вкладке «Статистика».',
      en: 'The whole carsua.app zone: DNS, proxy and cache, bot protection, origin certificate, Access in front of the CMS and WordPress admins. Also the traffic on the Statistics tab.'
    },
    why: {
      ua: 'Увесь трафік іде через Cloudflare, сервер приймає лише його адреси.',
      ru: 'Весь трафик идёт через Cloudflare, сервер принимает только его адреса.',
      en: 'All traffic goes through Cloudflare; the server accepts its addresses only.'
    },
    images: ['caddy', 'api', 'cms', 'wp']
  },
  {
    label: 'Cloudflare - Turnstile widgets',
    href: 'https://dash.cloudflare.com/?to=/:account/turnstile',
    icon: '🛡️',
    what: {
      ua: 'Перевірка «не бот» під час надсилання коду на email і в контактній формі.',
      ru: 'Проверка «не бот» при отправке кода на email и в контактной форме.',
      en: 'The bot check on "send code" by email and on the contact form.'
    },
    why: {
      ua: 'Не дає ботам розсилати листи від нашого імені та витрачати квоту Resend.',
      ru: 'Не даёт ботам рассылать письма от нашего имени и тратить квоту Resend.',
      en: 'Stops bots from sending mail in our name and using up the Resend quota.'
    },
    images: ['api']
  },
  {
    label: 'Cloudflare - Pages project (carsua-landing)',
    href: 'https://dash.cloudflare.com/?to=/:account/pages/view/carsua-landing',
    icon: '📄',
    what: {
      ua: 'Лендінг (Astro): історії з даних, сторінки марок і регіонів. Під час збірки читає CMS та API; публікація в CMS запускає перезбірку.',
      ru: 'Лендинг (Astro): истории из данных, страницы марок и регионов. Во время сборки читает CMS и API; публикация в CMS запускает пересборку.',
      en: 'The landing (Astro): data stories, brand and region pages. Reads the CMS and the API at build time; publishing in the CMS triggers a rebuild.'
    },
    why: {
      ua: 'Тут видно журнали збірки та чи вийшла свіжа публікація.',
      ru: 'Здесь видны журналы сборки и вышла ли свежая публикация.',
      en: 'Build logs, and whether a new publication went live.'
    },
    images: ['cms', 'api']
  },
  {
    label: 'Cloudflare - R2 backups bucket',
    href: 'https://dash.cloudflare.com/?to=/:account/r2/overview',
    icon: '🗄️',
    what: {
      ua: 'Сховище R2: бекапи бази, фото за спільними посиланнями та медіафайли CMS.',
      ru: 'Хранилище R2: бэкапы базы, фото по общим ссылкам и медиафайлы CMS.',
      en: 'R2 storage: database backups, photos behind shared links and CMS media.'
    },
    why: {
      ua: 'Копії лежать поза сервером; перевірити свіжість бекапу та обсяг (безкоштовно 10 ГБ).',
      ru: 'Копии лежат вне сервера; проверить свежесть бэкапа и объём (бесплатно 10 ГБ).',
      en: 'Copies live off the server; check backup freshness and size (10 GB free).'
    },
    images: ['postgres', 'api', 'cms']
  },
  {
    label: 'Backblaze B2 - logs archive bucket (carsua-logs)',
    href: 'https://secure.backblaze.com/b2_buckets.htm',
    icon: '🪣',
    what: {
      ua: 'Архів журналів контейнерів, які Vector пише на диск, а нічне завдання копіює сюди.',
      ru: 'Архив журналов контейнеров, которые Vector пишет на диск, а ночное задание копирует сюда.',
      en: 'Archive of container logs that Vector writes to disk and a nightly job copies here.'
    },
    why: {
      ua: 'Вкладка «Логи» зберігає лише 14 днів; давніші шукати тут.',
      ru: 'Вкладка «Логи» хранит только 14 дней; более старые искать здесь.',
      en: 'The Logs tab keeps 14 days only; older lines are here.'
    },
    images: ['vector']
  },
  {
    label: 'Squarespace - domain and DNS settings',
    href: 'https://account.squarespace.com/domains/managed/carsua.app/dns/dns-settings',
    icon: '🔗',
    what: {
      ua: 'Реєстратор домену carsua.app: продовження, сервери імен і DS-запис DNSSEC. Самі DNS-записи редагуються в Cloudflare.',
      ru: 'Регистратор домена carsua.app: продление, серверы имён и DS-запись DNSSEC. Сами DNS-записи редактируются в Cloudflare.',
      en: 'Registrar of carsua.app: renewal, nameservers and the DNSSEC DS record. DNS records themselves are edited in Cloudflare.'
    },
    why: {
      ua: 'Якщо домен не продовжити, перестане працювати все.',
      ru: 'Если домен не продлить, перестанет работать всё.',
      en: 'If the domain lapses, everything stops.'
    },
    images: []
  },
  {
    label: 'Contabo - VPS servers',
    href: 'https://my.contabo.com/servers/vps',
    icon: '🖥️',
    what: {
      ua: 'Сервер, на якому працюють усі контейнери: перезавантаження, VNC-консоль, знімки, оплата.',
      ru: 'Сервер, на котором работают все контейнеры: перезагрузка, VNC-консоль, снимки, оплата.',
      en: 'The server that runs every container: reboot, VNC console, snapshots, billing.'
    },
    why: {
      ua: 'Запасний вхід, коли SSH недоступний, і знімок перед ризикованими змінами.',
      ru: 'Запасной вход, когда SSH недоступен, и снимок перед рискованными изменениями.',
      en: 'The way in when SSH fails, and a snapshot before risky changes.'
    },
    images: []
  },
  {
    label: 'Healthchecks.io - cron job checks',
    href: 'https://healthchecks.io/projects/8beb7bde-da0f-46d1-b2d4-b16926a07f5a/checks/',
    icon: '💓',
    what: {
      ua: 'Перевірки cron-завдань: імпорт даних, бекапи, стан контейнерів щохвилини та аудит сервера.',
      ru: 'Проверки cron-заданий: импорт данных, бэкапы, состояние контейнеров каждую минуту и аудит сервера.',
      en: 'Cron job checks: data ingest, backups, the per-minute container status and the host audit.'
    },
    why: {
      ua: 'Лист, якщо завдання впало або взагалі не запустилося.',
      ru: 'Письмо, если задание упало или вообще не запустилось.',
      en: 'An email when a job fails or does not run at all.'
    },
    images: ['ingest', 'postgres']
  },
  {
    label: 'UptimeRobot - uptime monitors',
    href: 'https://dashboard.uptimerobot.com/monitors',
    icon: '📡',
    what: {
      ua: 'Зовнішня перевірка головної сторінки та /healthz кожні 5 хвилин.',
      ru: 'Внешняя проверка главной страницы и /healthz каждые 5 минут.',
      en: 'An outside check of the home page and /healthz every 5 minutes.'
    },
    why: {
      ua: 'Дізнатися, що сайт лежить, навіть коли мовчить увесь сервер.',
      ru: 'Узнать, что сайт лежит, даже когда молчит весь сервер.',
      en: 'To learn the site is down even when the whole server is silent.'
    },
    images: ['caddy', 'api']
  },
  {
    label: 'GitHub - Actions and deploys',
    href: 'https://github.com/Krak86/carplates-v2/actions',
    icon: '⚙️',
    what: {
      ua: 'CI (тести, безпека) та деплой: push у main збирає образи та оновлює сервер.',
      ru: 'CI (тесты, безопасность) и деплой: push в main собирает образы и обновляет сервер.',
      en: 'CI (tests, security) and deploys: a push to main builds the images and updates the server.'
    },
    why: {
      ua: 'Стежити за деплоєм і бачити, на якому кроці він упав.',
      ru: 'Следить за деплоем и видеть, на каком шаге он упал.',
      en: 'To follow a deploy and see which step failed.'
    },
    images: ['api', 'ingest', 'alpr', 'asr', 'cms', 'console', 'partners']
  },
  {
    label: 'GitHub - container images (GHCR)',
    href: 'https://github.com/Krak86?tab=packages',
    icon: '📦',
    what: {
      ua: 'Власні образи carsua-* з тегами за SHA коміту.',
      ru: 'Собственные образы carsua-* с тегами по SHA коммита.',
      en: 'Our own carsua-* images, tagged by commit SHA.'
    },
    why: {
      ua: 'Звідси сервер їх завантажує; старий тег потрібен для відкату.',
      ru: 'Отсюда сервер их скачивает; старый тег нужен для отката.',
      en: 'The server pulls from here; an older tag is what a rollback uses.'
    },
    images: ['api', 'ingest', 'alpr', 'asr', 'cms', 'console', 'partners']
  },
  {
    label: 'PostHog - analytics',
    href: 'https://eu.posthog.com/',
    icon: '📊',
    what: {
      ua: 'Анонімна статистика без cookie з вебзастосунку; API читає її для вкладки «Статистика».',
      ru: 'Анонимная статистика без cookie из веб-приложения; API читает её для вкладки «Статистика».',
      en: 'Anonymous cookieless statistics from the web app; the API reads them for the Statistics tab.'
    },
    why: {
      ua: 'Видно, якими функціями користуються.',
      ru: 'Видно, какими функциями пользуются.',
      en: 'Shows which features people use.'
    },
    images: ['api']
  },
  {
    label: 'Sentry - errors',
    href: 'https://sentry.io/',
    icon: '🐞',
    what: {
      ua: 'Помилки та швидкодія вебзастосунку й API (лише в продакшені, з увімкненою телеметрією).',
      ru: 'Ошибки и быстродействие веб-приложения и API (только в продакшене, при включённой телеметрии).',
      en: 'Errors and performance of the web app and the API (production only, with telemetry on).'
    },
    why: {
      ua: 'Дізнатися про збій і побачити стек раніше, ніж напише користувач.',
      ru: 'Узнать о сбое и увидеть стек раньше, чем напишет пользователь.',
      en: 'To see a failure and its stack before a user reports it.'
    },
    images: ['api']
  },
  {
    label: 'Google Search Console - indexing',
    href: 'https://search.google.com/search-console',
    icon: '🔍',
    what: {
      ua: 'Як Google індексує сторінки сайту: каталог /cars, sitemap, помилки.',
      ru: 'Как Google индексирует страницы сайта: каталог /cars, sitemap, ошибки.',
      en: 'How Google indexes the site: the /cars catalog, sitemaps, errors.'
    },
    why: {
      ua: 'Пошук - джерело відвідувачів; тут видно, які сторінки не потрапили в індекс.',
      ru: 'Поиск - источник посетителей; здесь видно, какие страницы не попали в индекс.',
      en: 'Search brings visitors; this shows which pages are not indexed.'
    },
    images: ['api']
  },
  {
    label: 'Google Cloud - OAuth client and Maps key',
    href: 'https://console.cloud.google.com/apis/credentials',
    icon: '🔐',
    what: {
      ua: 'Вхід через Google (сайт і консоль) та вбудовані карти Google для сервісів поблизу.',
      ru: 'Вход через Google (сайт и консоль) и встроенные карты Google для сервисов рядом.',
      en: 'Google sign-in (site and console) and the embedded Google Maps for nearby services.'
    },
    why: {
      ua: 'Тут дозволені домени й адреси повернення; помилка в них ламає вхід або карту.',
      ru: 'Здесь разрешённые домены и адреса возврата; ошибка в них ломает вход или карту.',
      en: 'Allowed origins and redirect addresses live here; a mistake breaks sign-in or the map.'
    },
    images: ['api', 'console']
  },
  {
    label: 'Google AI Studio - Gemini rate limits and usage',
    href: 'https://aistudio.google.com/rate-limit',
    icon: '✨',
    what: {
      ua: 'Квоти та витрата Gemini, який відповідає в AI-чаті. API рахує свій денний бюджет AI_DAILY_BUDGET.',
      ru: 'Квоты и расход Gemini, который отвечает в AI-чате. API считает свой дневной бюджет AI_DAILY_BUDGET.',
      en: 'Quota and usage of Gemini, which answers the AI chat. The API keeps its own daily AI_DAILY_BUDGET.'
    },
    why: {
      ua: 'Коли квота вичерпана, чат не відповідає або переходить на локальну модель (залежить від AI_CHAT_MODE).',
      ru: 'Когда квота исчерпана, чат не отвечает или переходит на локальную модель (зависит от AI_CHAT_MODE).',
      en: 'When the quota is used up, the chat stops answering or falls back to the local model (per AI_CHAT_MODE).'
    },
    images: ['api', 'llm']
  },
  {
    label: 'Google AI Studio - Gemini API keys',
    href: 'https://aistudio.google.com/api-keys',
    icon: '🗝️',
    what: {
      ua: 'Ключ GEMINI_API_KEY для AI-чату.',
      ru: 'Ключ GEMINI_API_KEY для AI-чата.',
      en: 'The GEMINI_API_KEY of the AI chat.'
    },
    why: {
      ua: 'Перевипустити або відкликати ключ. Без нього чат працює лише на локальній моделі, якщо її ввімкнено.',
      ru: 'Перевыпустить или отозвать ключ. Без него чат работает только на локальной модели, если она включена.',
      en: 'To rotate or revoke the key. Without it the chat works on the local model only, when that is enabled.'
    },
    images: ['api']
  },
  {
    label: 'Telegram - BotFather (login bot)',
    href: 'https://t.me/BotFather',
    icon: '✈️',
    what: {
      ua: 'Бот кнопки «Увійти через Telegram»: токен і дозволений домен (/setdomain).',
      ru: 'Бот кнопки «Войти через Telegram»: токен и разрешённый домен (/setdomain).',
      en: 'The bot behind "Sign in with Telegram": its token and allowed domain (/setdomain).'
    },
    why: {
      ua: 'API перевіряє підпис входу цим токеном.',
      ru: 'API проверяет подпись входа этим токеном.',
      en: 'The API verifies the sign-in signature with this token.'
    },
    images: ['api', 'caddy']
  },
  {
    label: 'Disqus - comments moderation',
    href: 'https://disqus.com/admin/',
    icon: '💬',
    what: {
      ua: 'Коментарі на сторінці обговорення. Завантажуються в браузері лише після кліку.',
      ru: 'Комментарии на странице обсуждения. Загружаются в браузере только после клика.',
      en: 'Comments on the Discussion page. Loaded in the browser only after a click.'
    },
    why: {
      ua: 'Модерація спаму та образ; у нашій базі коментарі не зберігаються.',
      ru: 'Модерация спама и оскорблений; в нашей базе комментарии не хранятся.',
      en: 'Moderating spam and abuse; comments are not stored in our database.'
    },
    images: []
  },
  {
    label: 'CarAPIS - cars for sale API (key and usage)',
    href: 'https://my.carapis.com/',
    icon: '🚙',
    what: {
      ua: 'Оголошення в блоці «Авто у продажу». Ліміт безкоштовного тарифу - 100 запитів на добу, лічильник є на вкладці «Сервер».',
      ru: 'Объявления в блоке «Авто в продаже». Лимит бесплатного тарифа - 100 запросов в сутки, счётчик есть на вкладке «Сервер».',
      en: 'Listings in the "Cars for sale" block. The free tier allows 100 requests a day; the Server tab shows the count.'
    },
    why: {
      ua: 'Без ключа CARAPIS_API_KEY блок вимкнено.',
      ru: 'Без ключа CARAPIS_API_KEY блок выключен.',
      en: 'Without CARAPIS_API_KEY the block is off.'
    },
    images: ['api']
  }
]
