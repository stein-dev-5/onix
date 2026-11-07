import type { ReactNode } from 'react'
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

function Phone({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <figure className="phone">
      <div className="phone-shell">
        <div className="phone-screen">{children}</div>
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

export function CatalogPhone() {
  return (
    <Phone caption="Каталог — кто свободен и сколько стоит минута">
      <div className="appbar">
        <b>Феникс</b>
        <span className="pill-money">1 450 ₽</span>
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
          <li key={p.name}>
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
        <span className="on">Главная</span>
        <span>Звонки</span>
        <span>Уроки</span>
        <span>Профиль</span>
      </nav>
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
