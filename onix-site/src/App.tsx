import { useEffect, useState } from 'react'
import Cabinet from './cabinet/Cabinet'
import { CATEGORIES, categoryTitle, getJSON, money, type Operator, type Stats } from './data'
import { CatalogPhone, ProfilePhone } from './preview'
import { OpenDesk } from './stage'
import { Icon } from './icons'
import './landing.css'

const faq = [
  {
    q: 'Сколько будет стоить звонок?',
    a: 'Столько, сколько проговорите. При ставке 60 ₽ в минуту 40 секунд стоят 40 ₽, полторы минуты — 90 ₽. Считаем по секундам, округляем до копейки и ничего не переносим на следующий звонок.',
  },
  {
    q: 'Что, если деньги закончатся во время разговора?',
    a: 'Разговор оборвётся сам — в долг не продолжаем. Чтобы начать новый, на балансе должна быть хотя бы стоимость минуты по ставке выбранного специалиста.',
  },
  {
    q: 'Я специалист. Как начать принимать звонки?',
    a: 'Зарегистрируйтесь с ролью специалиста, заполните карточку и выйдите на линию. Цену минуты назначаете сами, а доля с оплаченных секунд сразу появляется в кабинете.',
  },
]

export default function App() {
  if (window.location.pathname.startsWith('/app')) return <Cabinet />
  return <Site />
}

function Site() {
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
    <div className="landing-site">
      <header className="top">
        <a className="brand" href="#top" onClick={close}>
          <span className="mark" aria-hidden />
          Феникс
        </a>
        <nav className={menu ? 'open' : ''}>
          <a href="#open" onClick={close}>Где открыть</a>
          <a href="#people" onClick={close}>Как устроено</a>
          <a href="#price" onClick={close}>Оплата</a>
          <a href="#specialists" className={view === 'pro' ? 'on' : ''} onClick={close}>Специалистам</a>
          <a href="#faq" onClick={close}>Вопросы</a>
          <a href="/app">Кабинет</a>
        </nav>
        <a className="btn solid sm" href="/app">Начать разговор <Icon name="arrow" size={16} /></a>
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
            <h1>Можно просто<br /><em>поговорить.</em></h1>
            <p className="lead">
              Когда хочется разобраться в себе, найти ответ или просто быть услышанным.
              Выберите своего специалиста и поговорите голосом или по видео — в удобном для вас темпе.
            </p>
            <div className="hero-actions">
              <a className="btn solid" href="/app">Найти специалиста <Icon name="arrow" size={18} /></a>
              <a className="btn ghost" href="#people"><Icon name="phone" size={17} />Как это работает</a>
            </div>
            <ul className="assurances">
              <li>Живой разговор</li>
              <li>Цена известна заранее</li>
              <li>Без подписки</li>
            </ul>
          </div>
          <CatalogPhone />
        </section>

        <section className="landing-steps" id="people">
          <div className="steps-heading"><p className="kicker">С первого шага — проще</p><h2>Разговор, к которому<br />легко прийти.</h2><p>Без долгой записи и сложных решений.<br />Начните с того, что важно сейчас.</p></div>
          <div className="steps-list">{[
            { icon: 'search', title: 'Найдите своего человека', text: 'Посмотрите направления, опыт и стоимость. Выберите того, с кем хочется поговорить.' },
            { icon: 'phone', title: 'Начните разговор', text: 'Голос или видео — как вам комфортнее. Доступные специалисты уже на линии.' },
            { icon: 'clock', title: 'Оставайтесь в своём темпе', text: 'Платите только за время разговора. Вы сами решаете, когда его завершить.' },
          ].map((step, index) => <article key={step.title}><span className="step-icon"><Icon name={step.icon} size={23} /></span><div><small>0{index + 1}</small><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div>
        </section>
        <OpenDesk />

        <section className="split" id="price">
          <div>
            <p className="kicker">Деньги</p>
            <h2>Внимание — разговору.<br /><em>Всё остальное прозрачно.</em></h2>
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
            <h2>Остались вопросы?</h2>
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
        <p>Поддержка рядом, когда она нужна.</p>
      </footer>
    </div>
  )
}
