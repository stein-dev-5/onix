import { useEffect, useState } from 'react'
import { CATEGORIES, DOWNLOAD_URL, categoryTitle, getJSON, money, type Operator, type Stats } from './data'
import { Icon } from './icons'
import { CatalogPhone, ProfilePhone } from './preview'

const steps = [
  {
    n: '01',
    title: 'Смотрите, кто свободен',
    text: 'В каталоге сразу видно категорию, цену минуты, рейтинг и кто сейчас на линии.',
  },
  {
    n: '02',
    title: 'Звоните голосом или по видео',
    text: 'Списание идёт каждую секунду. На экране — баланс и сколько ещё можно говорить.',
  },
  {
    n: '03',
    title: 'Кладёте трубку — счёт закрыт',
    text: 'Оплачены только прошедшие секунды. Округление до копейки не копится от звонка к звонку.',
  },
]

const cabinet = [
  { k: '18 420 ₽', t: 'Доступно к выводу', d: 'Доля со звонков копится в кабинете, без скрытых удержаний в интерфейсе.' },
  { k: '45 ₽', t: 'Своя ставка', d: 'Цену минуты специалист ставит сам. Клиент видит её до того, как нажмёт вызов.' },
  { k: '0:18', t: 'Голосовая визитка', d: 'Короткое представление голосом — человек слышит, с кем будет говорить.' },
  { k: '100%', t: 'Темы и отзывы', d: 'Специализация, рейтинг и отзывы после оплаченных разговоров.' },
]

export default function App() {
  const [menu, setMenu] = useState(false)
  const [online, setOnline] = useState<number | null>(null)
  const [ops, setOps] = useState<Operator[] | null>(null)
  const [cat, setCat] = useState('all')

  useEffect(() => {
    getJSON<Stats>('/v1/public/stats')
      .then((s) => setOnline(s.operatorsOnline))
      .catch(() => setOnline(null))
    getJSON<Operator[]>('/v1/public/operators')
      .then(setOps)
      .catch(() => setOps([]))
  }, [])

  const shown = (ops ?? []).filter((o) => cat === 'all' || o.category === cat)
  const close = () => setMenu(false)

  return (
    <>
      <header className="top">
        <a className="brand" href="#top" onClick={close}>
          <span className="mark" aria-hidden />
          ONIX
        </a>
        <nav className={menu ? 'open' : ''}>
          <a href="#how" onClick={close}>Как это работает</a>
          <a href="#price" onClick={close}>Оплата</a>
          <a href="#cabinet" onClick={close}>Специалистам</a>
          <a href="#people" onClick={close}>Каталог</a>
        </nav>
        <a className="btn solid sm" href={DOWNLOAD_URL}>Скачать</a>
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
        <section className="hero">
          <div className="hero-copy">
            <p className="kicker">
              <i className="dot" />
              {online && online > 0 ? `${online} на линии` : 'Специалисты на связи'}
            </p>
            <h1>Поговорите с тем, кто уже на линии</h1>
            <p className="lead">
              Психолог, коуч, юрист или мастер по дому. Голос или видео — и оплата только за секунды,
              которые вы действительно проговорили.
            </p>
            <div className="hero-actions">
              <a className="btn solid" href={DOWNLOAD_URL}>Скачать для Android</a>
              <a className="btn ghost" href="#how">Как проходит звонок</a>
            </div>
            <ul className="assurances">
              <li>Без абонентской платы</li>
              <li>Списание каждую секунду</li>
              <li>Цена видна до вызова</li>
            </ul>
          </div>
          <CatalogPhone />
        </section>

        <section className="cats" id="people" aria-label="Направления">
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
            <h2>Три шага — и вы уже говорите</h2>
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
            <p className="lead">
              Перед звонком на балансе должна быть хотя бы минута. Дальше сервер списывает каждую секунду:
              цена минуты умножается на время и округляется вверх до копейки. Кончились деньги — звонок
              заканчивается сам, без «ещё чуть-чуть в долг».
            </p>
            <ul className="ticks">
              <li>Клиент видит остаток секунд во время разговора</li>
              <li>Специалист получает свою долю с каждой оплаченной секунды</li>
              <li>Возврат по жалобе приходит на баланс, не «в никуда»</li>
            </ul>
          </div>
          <ProfilePhone />
        </section>

        <section className="cabinet" id="cabinet">
          <div className="section-head">
            <p className="kicker">Для специалистов</p>
            <h2>Кабинет, в котором виден каждый рубль</h2>
            <p className="lead">Так устроен рабочий экран: ставка, голос, темы и сумма, которую уже можно забрать.</p>
          </div>
          <div className="bento">
            {cabinet.map((c) => (
              <article key={c.t}>
                <b>{c.k}</b>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
              </article>
            ))}
          </div>
          <a className="btn solid" href={DOWNLOAD_URL}>Стать специалистом в приложении</a>
        </section>

        {ops && ops.length > 0 && (
          <section className="people" id="live">
            <div className="section-head">
              <p className="kicker">Сейчас в каталоге</p>
              <h2>Живые карточки с сервера</h2>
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

        <section className="download" id="download">
          <div>
            <p className="kicker light">Приложение</p>
            <h2>ONIX на телефоне</h2>
            <p>Android-сборка ставится из файла. Роль — клиент или специалист — выбирается при регистрации.</p>
          </div>
          <a className="btn light" href={DOWNLOAD_URL}>
            <Icon name="android" size={18} />
            Скачать APK
          </a>
        </section>
      </main>

      <footer>
        <span className="brand">
          <span className="mark" aria-hidden />
          ONIX
        </span>
        <p>Помощь голосом и видео. Платите за разговор, не за ожидание.</p>
      </footer>
    </>
  )
}
