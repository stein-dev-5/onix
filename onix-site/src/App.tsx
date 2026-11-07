import { useEffect, useState } from 'react'
import { CATEGORIES, categoryTitle, getJSON, money, type Operator, type Stats } from './data'
import { Icon } from './icons'
import { CatalogPhone, ProfilePhone } from './preview'

const steps = [
  {
    n: '01',
    title: 'Регистрация и роль',
    text: 'Входите как клиент или как специалист. Клиенту нужен баланс, специалисту — заполненная карточка: о себе, образование, темы и цена минуты.',
  },
  {
    n: '02',
    title: 'Карточка до звонка',
    text: 'В каталоге видно, кто на линии. У человека есть ставка, рейтинг, текст о себе и короткая голосовая визитка — её можно послушать, не начиная оплачиваемый разговор.',
  },
  {
    n: '03',
    title: 'Голос или видео',
    text: 'Выбираете аудио или видео. Чтобы начать, на балансе должна быть хотя бы минута по этой ставке. Дальше деньги списываются каждую секунду, остаток виден на экране.',
  },
  {
    n: '04',
    title: 'Конец и чек',
    text: 'Кладёте трубку — или звонок закрывается сам, если деньги кончились. Оплачены только прошедшие секунды. Потом можно оставить отзыв или жалобу.',
  },
]

const stores = [
  {
    where: 'Android',
    store: 'RuStore',
    art: 'android',
    title: 'Приложение из RuStore',
    text: 'На телефон с Android Феникс ставится из RuStore. В магазине ищите «Феникс» и устанавливаете, как любое другое приложение. Отдельный файл с сайта качать не нужно.',
  },
  {
    where: 'iPhone',
    store: 'App Store',
    art: 'iphone',
    title: 'Приложение из App Store',
    text: 'На iPhone Феникс ставится из App Store. Если ставить приложение не хотите, ничего загружать не надо: тот же сервис открывается в браузере.',
  },
  {
    where: 'Браузер',
    store: 'Веб',
    art: 'web',
    title: 'Без установки',
    text: 'С компьютера, айфона или андроида Феникс открывается в браузере. Регистрация, каталог и звонок те же. Удобно, если магазин приложений под рукой нет.',
  },
] as const

function StoreArt({ kind }: { kind: (typeof stores)[number]['art'] }) {
  if (kind === 'android') {
    return (
      <svg className="store-art" viewBox="0 0 360 168" aria-hidden>
        <rect width="360" height="168" fill="#d7ead4" />
        <rect x="118" y="18" width="78" height="132" rx="16" fill="#3a2a24" />
        <rect x="124" y="28" width="66" height="112" rx="10" fill="#fbf7f1" />
        <circle cx="157" cy="58" r="16" fill="#c4623e" />
        <path d="M149 58h16M157 50v16" stroke="#fff8f3" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="134" y="84" width="46" height="8" rx="4" fill="#e3efe2" />
        <rect x="134" y="98" width="32" height="8" rx="4" fill="#f6ddcf" />
        <rect x="214" y="46" width="86" height="72" rx="16" fill="#fff" />
        <rect x="226" y="60" width="28" height="28" rx="8" fill="#c4623e" />
        <path d="M234 74h12M240 68v12" stroke="#fff8f3" strokeWidth="2" strokeLinecap="round" />
        <rect x="262" y="64" width="26" height="6" rx="3" fill="#3a2a24" />
        <rect x="262" y="76" width="18" height="5" rx="2.5" fill="#8a7166" />
        <rect x="226" y="96" width="62" height="10" rx="5" fill="#3a2a24" />
      </svg>
    )
  }
  if (kind === 'iphone') {
    return (
      <svg className="store-art" viewBox="0 0 360 168" aria-hidden>
        <rect width="360" height="168" fill="#f3d4c4" />
        <rect x="132" y="16" width="96" height="136" rx="22" fill="#3a2a24" />
        <rect x="138" y="24" width="84" height="120" rx="16" fill="#fbf7f1" />
        <rect x="164" y="30" width="32" height="8" rx="4" fill="#3a2a24" />
        <rect x="152" y="50" width="22" height="22" rx="6" fill="#f6ddcf" />
        <rect x="180" y="50" width="22" height="22" rx="6" fill="#e3efe2" />
        <rect x="152" y="78" width="22" height="22" rx="6" fill="#e7e1f4" />
        <rect x="180" y="78" width="22" height="22" rx="6" fill="#c4623e" />
        <path d="M186 89h10M191 84v10" stroke="#fff8f3" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="158" y="112" width="44" height="16" rx="8" fill="#3a2a24" />
      </svg>
    )
  }
  return (
    <svg className="store-art" viewBox="0 0 360 168" aria-hidden>
      <rect width="360" height="168" fill="#ddd6f0" />
      <rect x="42" y="28" width="276" height="116" rx="16" fill="#fff" />
      <rect x="42" y="28" width="276" height="28" rx="16" fill="#3a2a24" />
      <rect x="42" y="44" width="276" height="12" fill="#3a2a24" />
      <circle cx="60" cy="42" r="4" fill="#e38a62" />
      <circle cx="74" cy="42" r="4" fill="#f3e6c8" />
      <circle cx="88" cy="42" r="4" fill="#c9d7c4" />
      <rect x="108" y="34" width="120" height="16" rx="8" fill="#5a463d" />
      <rect x="58" y="70" width="92" height="58" rx="10" fill="#f6ddcf" />
      <rect x="70" y="84" width="48" height="8" rx="4" fill="#3a2a24" />
      <rect x="70" y="98" width="68" height="6" rx="3" fill="#8a7166" />
      <rect x="162" y="70" width="140" height="22" rx="8" fill="#fbf7f1" />
      <circle cx="176" cy="81" r="6" fill="#c4623e" />
      <rect x="188" y="76" width="46" height="5" rx="2.5" fill="#3a2a24" />
      <rect x="188" y="84" width="28" height="4" rx="2" fill="#8a7166" />
      <rect x="162" y="98" width="140" height="22" rx="8" fill="#e3efe2" />
      <circle cx="176" cy="109" r="6" fill="#6a8f72" />
      <rect x="188" y="104" width="40" height="5" rx="2.5" fill="#3a2a24" />
      <rect x="188" y="112" width="24" height="4" rx="2" fill="#8a7166" />
    </svg>
  )
}

const facts = [
  { t: 'Это человек, не бот', d: 'На линии психолог, коуч, юрист или мастер. Ответ даёт он, а не сценарий.' },
  { t: 'Без абонентской платы', d: 'Нет тарифа «на месяц». Деньги списываются только пока идёт разговор.' },
  { t: 'Цена известна заранее', d: 'Ставка за минуту написана в карточке. Пока вы не нажали вызов, с баланса ничего не уходит.' },
]

const faq = [
  {
    q: 'Где скачать Феникс на Android?',
    a: 'В RuStore. Откройте магазин на телефоне, найдите «Феникс» и установите. Сайт не раздаёт установочный файл: официальный источник для Android — RuStore.',
  },
  {
    q: 'Где скачать на iPhone?',
    a: 'В App Store. Либо не ставьте приложение и откройте Феникс в браузере: каталог, звонок и оплата те же.',
  },
  {
    q: 'Можно без телефона, с компьютера?',
    a: 'Да. Веб-версия для браузера. Ставить ничего не нужно: вошли, пополнили баланс и позвонили.',
  },
  {
    q: 'Сколько стоит разговор?',
    a: 'Столько, сколько длился. Если минута стоит 60 ₽, то 40 секунд — 40 ₽, полторы минуты — 90 ₽. Сумма округляется вверх до копейки и не копится «хвостом» на следующий звонок.',
  },
  {
    q: 'Что будет, если деньги кончатся посреди разговора?',
    a: 'Звонок завершится сам. В долг разговор не продолжается. Перед стартом на балансе должна хватать хотя бы минута по ставке выбранного специалиста.',
  },
  {
    q: 'Как специалисту начать принимать звонки?',
    a: 'Зарегистрируйтесь с ролью специалиста, заполните карточку и выйдите на линию. Цену минуты ставите сами. Доля с оплаченных секунд копится в кабинете.',
  },
]

export default function App() {
  const [menu, setMenu] = useState(false)
  const [online, setOnline] = useState<number | null>(null)
  const [ops, setOps] = useState<Operator[] | null>(null)
  const [cat, setCat] = useState('all')
  const [view, setView] = useState<'home' | 'pro'>(() => (location.hash === '#specialists' ? 'pro' : 'home'))

  useEffect(() => {
    getJSON<Stats>('/v1/public/stats')
      .then((s) => setOnline(s.operatorsOnline))
      .catch(() => setOnline(null))
    getJSON<Operator[]>('/v1/public/operators')
      .then(setOps)
      .catch(() => setOps([]))
  }, [])

  useEffect(() => {
    const sync = () => setView(location.hash === '#specialists' ? 'pro' : 'home')
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  useEffect(() => {
    if (view === 'pro') {
      window.scrollTo(0, 0)
      return
    }
    const id = location.hash
    if (!id || id === '#top') {
      window.scrollTo(0, 0)
      return
    }
    requestAnimationFrame(() => document.querySelector(id)?.scrollIntoView())
  }, [view])

  const shown = (ops ?? []).filter((o) => cat === 'all' || o.category === cat)
  const close = () => setMenu(false)

  return (
    <>
      <header className="top">
        <a className="brand" href="#top" onClick={close}>
          <span className="mark" aria-hidden />
          Феникс
        </a>
        <nav className={menu ? 'open' : ''}>
          <a href="#open" onClick={close}>Где открыть</a>
          <a href="#how" onClick={close}>Как устроено</a>
          <a href="#price" onClick={close}>Оплата</a>
          <a href="#specialists" className={view === 'pro' ? 'on' : ''} onClick={close}>Специалистам</a>
          <a href="#faq" onClick={close}>Вопросы</a>
        </nav>
        <a className="btn solid sm" href="#open">Где открыть</a>
        <button
          type="button"
          className="burger"
          aria-label={menu ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
        >
          <i /><i /><i />
        </button>
      </header>

      <main id="top">
        {view === 'pro' ? (
          <section className="cabinet" id="specialists">
            <div className="section-head">
              <p className="kicker">Для специалистов</p>
              <h2>Кабинет, в котором виден каждый рубль</h2>
              <p className="lead">
                Роль выбирается при регистрации. Дальше вы сами решаете, когда быть на линии и сколько стоит ваша минута.
                Клиент эту цену видит до вызова.
              </p>
            </div>
            <div className="bento">
              <article>
                <b>Своя ставка</b>
                <h3>Цена минуты</h3>
                <p>Ставите сами. Пока вы не на линии, новые звонки не приходят. Пропущенные подряд снимают с линии, чтобы клиент не звонил в пустоту.</p>
              </article>
              <article>
                <b>0:18</b>
                <h3>Голосовая визитка</h3>
                <p>Короткое представление голосом. Человек слышит вас до того, как начнётся оплачиваемый разговор.</p>
              </article>
              <article>
                <b>Доля</b>
                <h3>Начисление сразу</h3>
                <p>С каждой оплаченной секунды ваша доля прибавляется в кабинете. Сумму к выводу видно отдельно от оборота.</p>
              </article>
              <article>
                <b>Отзыв</b>
                <h3>После оплаченного звонка</h3>
                <p>Оценку оставляют на разговор, за который заплатили. Рейтинг в карточке пересчитывается по этим отзывам.</p>
              </article>
            </div>
            <a className="btn solid" href="#open">Открыть Феникс и выбрать роль специалиста</a>
          </section>
        ) : (
        <>
        <section className="hero">
          <div className="hero-copy">
            <p className="kicker">
              <i className="dot" />
              {online && online > 0 ? `${online} на линии` : 'Живые специалисты'}
            </p>
            <h1>Поговорите с тем, кто уже на линии</h1>
            <p className="lead">
              Феникс соединяет с психологом, коучем, юристом или мастером по дому.
              Это голос или видео с человеком, а не чат с ботом. Платите за секунды разговора,
              без абонентской платы и без пакета «на месяц».
            </p>
            <div className="hero-actions">
              <a className="btn solid" href="#open">Android, iPhone или браузер</a>
              <a className="btn ghost" href="#how">Как проходит звонок</a>
            </div>
            <ul className="assurances">
              <li>Android — RuStore</li>
              <li>iPhone — App Store</li>
              <li>Или сразу в браузере</li>
            </ul>
          </div>
          <CatalogPhone />
        </section>

        <section className="stores" id="open">
          <div className="section-head">
            <p className="kicker">Где открыть</p>
            <h2>Три входа, один и тот же Феникс</h2>
          </div>
          <div className="store-grid">
            {stores.map((s) => (
              <article key={s.store}>
                <StoreArt kind={s.art} />
                <span>{s.where}</span>
                <b>{s.store}</b>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="facts" aria-label="Коротко о сервисе">
          {facts.map((f) => (
            <article key={f.t}>
              <h2>{f.t}</h2>
              <p>{f.d}</p>
            </article>
          ))}
        </section>

        <section className="cats" id="people" aria-label="Направления">
          <div className="section-head">
            <p className="kicker">С кем говорить</p>
            <h2>Шесть направлений, одна кнопка вызова</h2>
            <p className="lead">Специалист сам выбирает тему и цену. Вы видите это до звонка и выбираете того, кто свободен.</p>
          </div>
          {CATEGORIES.map((c) => (
            <article key={c.id}>
              <span className="cat-icon">
                <Icon name={c.id} size={20} />
              </span>
              <h2>{c.title}</h2>
              <p>{c.text}</p>
            </article>
          ))}
        </section>

        <section className="how" id="how">
          <div className="section-head">
            <p className="kicker">Разговор</p>
            <h2>Что происходит от входа до чека</h2>
          </div>
          <ol>
            {steps.map((s) => (
              <li key={s.n}>
                <span>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="split" id="price">
          <div>
            <p className="kicker">Деньги</p>
            <h2>Минута стоит ровно столько, сколько написано в карточке</h2>
            <ul className="ticks">
              <li>На экране звонка видно, сколько секунд ещё оплачено</li>
              <li>Кончился баланс — разговор заканчивается, в долг не уходит</li>
              <li>Специалист получает свою долю с оплаченных секунд</li>
              <li>Жалоба разбирается в поддержке, возврат приходит на баланс</li>
            </ul>
          </div>
          <ProfilePhone />
        </section>

        {ops && ops.length > 0 && (
          <section className="people" id="live">
            <div className="section-head">
              <p className="kicker">Сейчас в каталоге</p>
              <h2>Кто уже заполнил карточку</h2>
            </div>
            <div className="filters">
              <button type="button" className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>Все</button>
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>
                  {c.title}
                </button>
              ))}
            </div>
            <ul className="grid">
              {shown.map((o) => (
                <li key={o.id}>
                  <span className="avatar peach">{o.name.slice(0, 1)}</span>
                  <div>
                    <strong>
                      {o.name}
                      {o.online && <i className="dot" />}
                    </strong>
                    <small>
                      {categoryTitle(o.category)}
                      {o.experienceYears ? ` · ${o.experienceYears} лет` : ''}
                      {o.rating > 0 ? ` · ★ ${o.rating.toFixed(1)}` : ''}
                    </small>
                    {o.about && <p>{o.about}</p>}
                  </div>
                  <b>{money(o.pricePerMinute)}<small>/мин</small></b>
                </li>
              ))}
            </ul>
            {shown.length === 0 && <p className="empty">В этой категории пока никого нет.</p>}
          </section>
        )}

        <section className="faq" id="faq">
          <div className="section-head">
            <p className="kicker">Вопросы</p>
            <h2>Коротко, если осталось неясно</h2>
          </div>
          {faq.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </section>
        </>
        )}
      </main>

      <footer>
        <span className="brand">
          <span className="mark" aria-hidden />
          Феникс
        </span>
        <p>Android — RuStore. iPhone — App Store или браузер. Компьютер — тоже в браузере.</p>
      </footer>
    </>
  )
}
