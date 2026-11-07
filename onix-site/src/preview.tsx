import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from './icons'

function Wave() {
  const bars = [8, 14, 20, 12, 22, 10, 18, 7, 16, 21, 11, 19, 9, 15, 6, 13, 18, 8]
  return (
    <span className="wave" aria-hidden>
      {bars.map((h, i) => (
        <i key={i} style={{ height: h }} />
      ))}
    </span>
  )
}

function Phone({ children, caption, mode }: { children: ReactNode; caption: string; mode?: string }) {
  return (
    <figure className="phone">
      <div className="phone-shell">
        <div className={`phone-screen${mode ? ` is-${mode}` : ''}`}>
          <div className="status">
            <span>21:41</span>
            <i className="island" />
            <span>5G</span>
          </div>
          <div className="phone-body">{children}</div>
          <i className="homebar" />
        </div>
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}

const people = [
  { name: 'Анна Сергеева', role: 'Психолог', price: '45 ₽', rating: '4.9', tone: 'peach', online: true, note: 'тревога, выгорание' },
  { name: 'Дмитрий В.', role: 'Юрист', price: '60 ₽', rating: '4.8', tone: 'sage', online: true, note: 'семья и жильё' },
  { name: 'Ксения Миронова', role: 'Мастер', price: '30 ₽', rating: '5.0', tone: 'lilac', online: false, note: 'покажет по видео' },
]

type Scene = 'home' | 'ping' | 'ring' | 'answer' | 'talk' | 'hang' | 'rate'

const SCRIPT: { scene: Scene; ms: number }[] = [
  { scene: 'home', ms: 1400 },
  { scene: 'ping', ms: 1600 },
  { scene: 'ring', ms: 1700 },
  { scene: 'answer', ms: 520 },
  { scene: 'talk', ms: 3400 },
  { scene: 'hang', ms: 520 },
  { scene: 'rate', ms: 3800 },
]

const REVIEW = 'Спокойно объяснила, что делать первым.'

function useDemo() {
  const [scene, setScene] = useState<Scene>('home')
  const [sec, setSec] = useState(0)
  const [chars, setChars] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let i = 0
    let timer = 0
    const step = () => {
      setScene(SCRIPT[i].scene)
      timer = window.setTimeout(() => {
        i = (i + 1) % SCRIPT.length
        step()
      }, SCRIPT[i].ms)
    }
    step()
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (scene === 'home') setSec(0)
    if (scene !== 'talk') return
    const started = Date.now()
    const id = window.setInterval(() => {
      setSec(Math.min(3, Math.floor((Date.now() - started) / 1000)))
    }, 200)
    return () => window.clearInterval(id)
  }, [scene])

  useEffect(() => {
    if (scene !== 'rate') {
      setChars(0)
      return
    }
    const id = window.setInterval(() => setChars((c) => Math.min(REVIEW.length, c + 1)), 36)
    return () => window.clearInterval(id)
  }, [scene])

  return { scene, sec, chars }
}

function rub(n: number) {
  const [whole, frac] = n.toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return frac === '00' ? `${grouped} ₽` : `${grouped},${frac} ₽`
}

export function CatalogPhone() {
  const { scene, sec, chars } = useDemo()
  const spent = scene === 'rate' ? 2.25 : scene === 'talk' || scene === 'hang' ? sec * 0.75 : 0
  const cost = spent.toFixed(2).replace('.', ',')
  const live = scene === 'talk' || scene === 'hang'
  const onCall = scene === 'ring' || scene === 'answer' || live

  return (
    <Phone mode={scene} caption="Уведомление, ответ, три секунды разговора, оценка и отзыв">
      <div className="appbar">
        <b>Феникс</b>
        <span className="pill-money">{rub(1450 - spent)}</span>
      </div>
      <div className="urgent">
        <div>
          <strong>Нужна поддержка прямо сейчас?</strong>
          <span>Соединим за 30 секунд</span>
        </div>
        <em>30 сек</em>
      </div>
      <div className="chips">
        <span className="chip on">Все</span>
        <span className="chip">Психолог</span>
        <span className="chip">Юрист</span>
      </div>
      <ul className="plist">
        {people.map((p) => (
          <li key={p.name} className={p.name.startsWith('Анна') && scene === 'ping' ? 'lift' : ''}>
            <span className={`avatar ${p.tone}`}>{p.name.slice(0, 1)}</span>
            <span className="who">
              <strong>
                {p.name}
                {p.online && <i className="dot" />}
              </strong>
              <small>
                {p.role} · {p.note}
              </small>
            </span>
            <span className="meta">
              <b>{p.price}</b>
              <small>★ {p.rating}</small>
            </span>
          </li>
        ))}
      </ul>
      <nav className="tabs" aria-hidden>
        <span className={onCall ? '' : 'on'}>Главная</span>
        <span className={onCall ? 'on' : ''}>Звонки</span>
        <span>Уроки</span>
        <span>Профиль</span>
      </nav>

      <div className={`toast ${scene === 'ping' ? 'show' : ''}`} role="status">
        <span className="avatar peach">А</span>
        <span>
          <b>Анна Сергеева</b>
          <small>Могу взять звонок прямо сейчас</small>
        </span>
      </div>

      <div className={`stage call ${scene} ${onCall ? 'show' : ''}`}>
        <small>{live ? 'на линии' : 'входящий вызов'}</small>
        <span className="avatar peach xl">А</span>
        <strong>Анна Сергеева</strong>
        <em>Психолог · 45 ₽/мин</em>
        {live ? (
          <>
            <b className="timer">0:0{sec}</b>
            <Wave />
            <span className="live-cost">списано {cost} ₽</span>
            <span className="keys">
              <span className="key">
                <i className="no"><Icon name="phone" size={22} /></i>
                <small>Сброс</small>
              </span>
            </span>
          </>
        ) : (
          <span className="keys">
            <span className="key">
              <i className="no"><Icon name="phone" size={22} /></i>
              <small>Сброс</small>
            </span>
            <span className="key">
              <i className="yes"><Icon name="phone" size={22} /></i>
              <small>Ответить</small>
            </span>
          </span>
        )}
      </div>

      <div className={`stage rate ${scene === 'rate' ? 'show' : ''}`}>
        <span className="avatar peach xl">А</span>
        <small>звонок завершён</small>
        <strong>3 секунды · 2,25 ₽</strong>
        <span className="stars" aria-label="Оценка 5 из 5">
          {[0, 1, 2, 3, 4].map((n) => (
            <Icon key={n} name="star" size={20} fill />
          ))}
        </span>
        <p className="review">{REVIEW.slice(0, chars)}{chars < REVIEW.length && <i className="caret" />}</p>
        <em className={chars === REVIEW.length ? 'sent' : ''}>Отзыв отправлен</em>
      </div>
    </Phone>
  )
}

export function ProfilePhone() {
  return (
    <Phone caption="Карточка — голос, цена и образование до звонка">
      <div className="appbar">
        <b>Карточка</b>
        <span className="pill-money quiet">★ 4.9</span>
      </div>
      <div className="profile-head">
        <span className="avatar peach lg">А</span>
        <div>
          <strong>Анна Сергеева</strong>
          <small>Психолог · 8 лет · на линии</small>
        </div>
      </div>
      <div className="voice">
        <button type="button" className="play" aria-label="Слушать визитку">
          <Icon name="phone" size={16} />
        </button>
        <div>
          <b>Голосовая визитка</b>
          <Wave />
        </div>
        <small>0:18</small>
      </div>
      <div className="tariffs">
        <p>Прозрачные тарифы</p>
        <div>
          <span>
            <b>45 ₽</b>
            <small>минута голоса</small>
          </span>
          <span>
            <b>12 ₽</b>
            <small>за 10 секунд</small>
          </span>
        </div>
      </div>
      <div className="edu">
        <p>Образование</p>
        <strong>МГУ, клиническая психология</strong>
        <small>Сертификат супервизии · 2024</small>
      </div>
      <button type="button" className="call-bar">
        Позвонить · 45 ₽/мин
      </button>
    </Phone>
  )
}
