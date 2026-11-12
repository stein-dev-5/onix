import { useState } from 'react'
import { DOWNLOAD_URL } from './data'
import { Icon } from './icons'
import './stage.css'

const entries = [
  {
    id: 'android',
    where: 'Android',
    store: 'APK для теста',
    icon: 'android',
    title: 'Всё нужное — в паре касаний',
    text: 'Скачайте APK, установите и выберите специалиста. Приложение само проверит обновление и предложит установить новую версию — переустанавливать вручную не нужно.',
  },
  {
    id: 'iphone',
    where: 'iPhone',
    store: 'App Store',
    icon: 'apple',
    title: 'Знакомый экран. Живой разговор',
    text: 'Загрузите приложение из App Store или откройте веб-версию. Ваши специалисты и баланс остаются на месте.',
  },
  {
    id: 'web',
    where: 'Браузер',
    store: 'Без установки',
    icon: 'globe',
    title: 'Ничего скачивать не нужно',
    text: 'Откройте Феникс на компьютере или телефоне, войдите в аккаунт и начните разговор прямо в браузере.',
  },
] as const

type EntryId = (typeof entries)[number]['id']

const sample = [
  { name: 'Анна', role: 'Психолог', price: '45 ₽/мин', tone: 'peach' },
  { name: 'Дмитрий', role: 'Юрист', price: '60 ₽/мин', tone: 'sage' },
]

export function OpenDesk() {
  const [id, setId] = useState<EntryId>('android')
  const [picked, setPicked] = useState(sample[0].name)
  const current = entries.find((e) => e.id === id) ?? entries[0]

  return (
    <section className="stores" id="open">
      <div className="open-studio">
        <div className="open-heading">
          <div>
            <p className="kicker light">Феникс с собой</p>
            <h2>Разговор начинается там, где удобно вам</h2>
          </div>
          <p>Телефон или компьютер — интерфейс остаётся знакомым, а специалисты всё так же на линии.</p>
        </div>

        <div className="open-layout">
          <div className="open-copy">
            <div className="open-switch" role="tablist" aria-label="Выберите устройство">
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  id={`access-tab-${entry.id}`}
                  type="button"
                  role="tab"
                  aria-selected={id === entry.id}
                  aria-controls="access-panel"
                  className={id === entry.id ? 'on' : ''}
                  onClick={() => setId(entry.id)}
                >
                  <Icon name={entry.icon} size={19} />
                  <span><b>{entry.where}</b><small>{entry.store}</small></span>
                </button>
              ))}
            </div>
            <div
              className="open-description"
              id="access-panel"
              role="tabpanel"
              aria-labelledby={`access-tab-${id}`}
              key={id}
            >
              <span className="open-step">0{entries.findIndex((entry) => entry.id === id) + 1} / 03</span>
              <h3>{current.title}</h3>
              <p>{current.text}</p>
              {current.id === 'android' ? (
                <a className="open-cta" href={DOWNLOAD_URL} download>
                  Скачать APK <Icon name="download" size={19} />
                </a>
              ) : (
                <a className="open-cta" href="/app">
                  Открыть веб-версию <Icon name="arrow" size={19} />
                </a>
              )}
              <small className="open-note">
                <Icon name="check" size={15} />
                {current.id === 'android'
                  ? 'APK для Android · обновления внутри приложения'
                  : 'Один аккаунт на всех устройствах'}
              </small>
            </div>
          </div>

          <div className="access-scene" data-kind={id}>
            <span className="access-orb one" aria-hidden />
            <span className="access-orb two" aria-hidden />
            <div className="access-float top"><i className="dot" /> Живые специалисты</div>
            <div className="access-device" key={id}>
              <div className={`access-chrome ${id === 'web' ? 'browser' : ''}`}>
                {id === 'web' ? <><i /><i /><i /><span>fenix.app / каталог</span></> : <><b>9:41</b><span>{current.store}</span><i /></>}
              </div>
              <div className="access-app">
                <div className="access-app-head">
                  <span className="brand"><span className="mark" aria-hidden />Феникс</span>
                  <span className="access-balance">500 ₽</span>
                </div>
                <div className="access-app-title"><b>Кому позвоним?</b><small><i className="dot" /> 2 на линии</small></div>
                <div className="access-people">
                  {sample.map((person) => (
                    <button
                      type="button"
                      key={person.name}
                      className={picked === person.name ? 'on' : ''}
                      aria-pressed={picked === person.name}
                      onClick={() => setPicked(person.name)}
                    >
                      <span className={`avatar ${person.tone}`}>{person.name.slice(0, 1)}</span>
                      <span><strong>{person.name}</strong><small>{person.role} · на линии</small></span>
                      <b>{person.price}</b>
                    </button>
                  ))}
                </div>
                <a className="access-call" href="/app">
                  <span><Icon name="phone" size={17} /> Позвонить {picked === 'Анна' ? 'Анне' : 'Дмитрию'}</span>
                  <Icon name="arrow" size={18} />
                </a>
                <p>Оплата начнётся после ответа специалиста</p>
              </div>
            </div>
            <div className="access-float bottom"><Icon name="shield" size={18} /> Цена видна до звонка</div>
          </div>
        </div>

        <div className="access-benefits">
          <article><span><Icon name="user" /></span><div><h3>Не бот. Человек.</h3><p>Слушает, уточняет и отвечает именно на вашу ситуацию.</p></div></article>
          <article><span><Icon name="clock" /></span><div><h3>Только время разговора</h3><p>Никаких пакетов и абонентской платы — лишь прошедшие секунды.</p></div></article>
          <article><span><Icon name="wallet" /></span><div><h3>Без сюрпризов в счёте</h3><p>Ставка видна заранее. До ответа специалиста баланс не меняется.</p></div></article>
        </div>
      </div>
    </section>
  )
}
