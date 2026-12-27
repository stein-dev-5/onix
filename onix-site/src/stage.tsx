import { useState } from 'react';
import { DOWNLOAD_URL } from './data';
import { Icon } from './icons';
import './stage.css';
const entries = [
  {
    id: 'android',
    where: 'Android',
    store: 'Приложение',
    icon: 'android',
    title: 'Всё нужное — в паре касаний',
    text: 'Выберите специалиста и начните разговор в приложении. Баланс, история звонков и отзывы — под рукой.',
  },
  {
    id: 'iphone',
    where: 'iPhone',
    store: 'Приложение',
    icon: 'apple',
    title: 'Знакомый экран. Живой разговор',
    text: 'Готовим приложение для iPhone — с вашими специалистами, звонками и личным кабинетом. Пока можно начать разговор в веб-версии.',
  },
  {
    id: 'web',
    where: 'Браузер',
    store: 'Без установки',
    icon: 'globe',
    title: 'Ничего скачивать не нужно',
    text: 'Откройте Феникс на компьютере или телефоне, войдите в аккаунт и начните разговор прямо в браузере.',
  },
] as const;
type EntryId = (typeof entries)[number]['id'];
const sample = [
  {
    name: 'Анна Сергеева',
    short: 'Анна',
    role: 'Психолог',
    price: '45 ₽',
    rating: '4.9',
    about: 'Тревога, отношения, выгорание',
    tone: 'peach',
  },
  {
    name: 'Дмитрий Волков',
    short: 'Дмитрий',
    role: 'Юрист',
    price: '60 ₽',
    rating: '4.8',
    about: 'Семья и личные вопросы',
    tone: 'sage',
  },
];
export function OpenDesk() {
  const [id, setId] = useState<EntryId>('android');
  const [picked, setPicked] = useState(sample[0].name);
  const selected = sample.find((person) => person.name === picked) || sample[0];
  const current = entries.find((e) => e.id === id) ?? entries[0];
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
                  <span>
                    <b>{entry.where}</b>
                    <small>{entry.store}</small>
                  </span>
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
                  Скачать приложение <Icon name="download" size={19} />
                </a>
              ) : current.id === 'iphone' ? (
                <div className="iphone-release">
                  <span>
                    <Icon name="apple" size={17} />
                    Приложение скоро
                  </span>
                  <a href="/app">
                    Пока открыть в браузере <Icon name="arrow" size={16} />
                  </a>
                </div>
              ) : (
                <a className="open-cta" href="/app">
                  Открыть веб-версию <Icon name="arrow" size={19} />
                </a>
              )}
              <small className="open-note">
                <Icon name="check" size={15} />
                {current.id === 'android'
                  ? 'Ваши специалисты всегда рядом'
                  : 'Один аккаунт на всех устройствах'}
              </small>
            </div>
          </div>

          <div className="access-scene" data-kind={id}>
            <span className="access-orb one" aria-hidden />
            <span className="access-orb two" aria-hidden />
            <div className="access-device" key={id}>
              {id === 'web' ? (
                <div className="device-browser-toolbar">
                  <span className="device-window-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="device-address">
                    <Icon name="lock" size={10} />
                    Личный кабинет Феникс
                  </span>
                  <Icon name="user" size={13} />
                </div>
              ) : (
                <div className={`device-statusbar ${id}`}>
                  <b>9:41</b>
                  {id === 'iphone' && <i className="device-camera-island" />}
                  <DeviceIndicators />
                </div>
              )}
              <div className="device-workspace">
                {id === 'web' && (
                  <aside className="device-sidebar" aria-hidden>
                    <span className="mark" />
                    <span className="active">
                      <Icon name="psychology" size={16} />
                      Для вас
                    </span>
                    <span>
                      <Icon name="clock" size={16} />
                      Звонки
                    </span>
                    <span>
                      <Icon name="wallet" size={16} />
                      Баланс
                    </span>
                    <span>
                      <Icon name="user" size={16} />
                      Профиль
                    </span>
                  </aside>
                )}
                <div className="device-main">
                  <div className="device-header">
                    <span className="brand">
                      <span className="mark" aria-hidden />
                      Феникс
                    </span>
                    <span className="device-wallet">
                      <Icon name="wallet" size={12} />
                      <b>500 ₽</b>
                    </span>
                  </div>
                  <div className="device-welcome">
                    <small>ВАШЕ ПРОСТРАНСТВО</small>
                    <h3>
                      С кем хочется <br />
                      поговорить?
                    </h3>
                    <p>Выберите своего человека.</p>
                  </div>
                  <div className="device-search">
                    <Icon name="search" size={13} />
                    <span>Имя или то, что волнует</span>
                  </div>
                  <div className="device-category-row" aria-hidden>
                    <span className="active">Все</span>
                    <span>Психологи</span>
                    <span>Другие</span>
                  </div>
                  <div className="device-people">
                    {sample.map((person) => (
                      <button
                        key={person.name}
                        className={picked === person.name ? 'selected' : ''}
                        aria-pressed={picked === person.name}
                        onClick={() => setPicked(person.name)}
                      >
                        <div className="device-person-top">
                          <span className={`device-person-avatar ${person.tone}`}>
                            {person.short === 'Анна' ? <img src="/demo/anna-avatar.png" alt="" /> : 'ДВ'}
                          </span>
                          <span className="device-person-identity">
                            <strong>{person.name}</strong>
                            <small>{person.role}</small>
                            <span className="device-person-status">
                              <i />
                              На линии
                            </span>
                          </span>
                          <span className="device-person-rating">
                            <Icon name="star" size={10} />
                            {person.rating}
                          </span>
                        </div>
                        <p>{person.about}</p>
                        <div className="device-person-bottom">
                          <span>
                            <b>{person.price}</b>
                            <small> / мин</small>
                          </span>
                          <span className="device-person-select">
                            {picked === person.name ? (
                              <Icon name="check" size={12} />
                            ) : (
                              <Icon name="arrow" size={12} />
                            )}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                  <a className="device-start-call" href="/app">
                    <Icon name="phone" size={16} />
                    <span>Поговорить с {selected.short === 'Анна' ? 'Анной' : 'Дмитрием'}</span>
                    <Icon name="arrow" size={15} />
                  </a>
                  <p className="device-call-note">{selected.price} / мин · оплата по секундам</p>
                  {id !== 'web' && (
                    <div className="device-bottom-tabs" aria-hidden>
                      <span className="active">
                        <Icon name="psychology" size={16} />
                        Для вас
                      </span>
                      <span>
                        <Icon name="phone" size={16} />
                        Звонки
                      </span>
                      <span>
                        <Icon name="wallet" size={16} />
                        Баланс
                      </span>
                      <span>
                        <Icon name="user" size={16} />
                        Профиль
                      </span>
                    </div>
                  )}
                </div>
              </div>
              {id !== 'web' && <div className="device-home-indicator" aria-hidden />}
            </div>
          </div>
        </div>

        <div className="access-benefits">
          <article>
            <span>
              <Icon name="user" />
            </span>
            <div>
              <h3>Не бот. Человек.</h3>
              <p>Слушает, уточняет и отвечает именно на вашу ситуацию.</p>
            </div>
          </article>
          <article>
            <span>
              <Icon name="clock" />
            </span>
            <div>
              <h3>Только время разговора</h3>
              <p>Никаких пакетов и абонентской платы — лишь прошедшие секунды.</p>
            </div>
          </article>
          <article>
            <span>
              <Icon name="wallet" />
            </span>
            <div>
              <h3>Без сюрпризов в счёте</h3>
              <p>Ставка видна заранее. До ответа специалиста баланс не меняется.</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
function DeviceIndicators() {
  return (
    <span className="device-status-icons" aria-label="Мобильная сеть, Wi-Fi, батарея">
      <svg viewBox="0 0 18 12" aria-hidden>
        <rect x="0" y="8" width="3" height="4" rx=".6" />
        <rect x="5" y="5" width="3" height="7" rx=".6" />
        <rect x="10" y="2" width="3" height="10" rx=".6" />
        <rect x="15" width="3" height="12" rx=".6" />
      </svg>
      <svg viewBox="0 0 18 14" aria-hidden>
        <path
          d="M1 4a12 12 0 0 1 16 0M4 7a7.5 7.5 0 0 1 10 0M7 10a3 3 0 0 1 4 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="9" cy="12.5" r="1" />
      </svg>
      <svg className="battery" viewBox="0 0 27 14" aria-hidden>
        <rect
          x="1"
          y="1"
          width="22"
          height="12"
          rx="3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity=".6"
        />
        <rect x="3" y="3" width="18" height="8" rx="1.4" />
        <path d="M25 5v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}
