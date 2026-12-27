import { PasswordRecovery } from './cabinet/workflows';
import { useEffect, useState } from 'react';
import Cabinet from './cabinet/Cabinet';
import { CATEGORIES, categoryTitle, DOWNLOAD_URL, getJSON, money, type Operator, type Stats } from './data';
import { CatalogPhone, ProfilePhone } from './preview';
import { OpenDesk } from './stage';
import { Icon } from './icons';
import './landing.css';
import './palette.css';
const faq = [
  {
    q: 'А если я пока не знаю, с чего начать?',
    a: 'Не нужно готовить речь или точно формулировать запрос. Можно начать с того, что происходит сейчас: что тревожит, утомляет или не даёт принять решение. Вы сами выбираете, чем готовы поделиться.',
  },
  {
    q: 'Как выбрать своего специалиста?',
    a: 'Начните с направления и описания в карточке. Посмотрите опыт, образование, отзывы и стоимость минуты. Выбирайте не только по рейтингу — важно, чтобы подход и темы работы были близки вашему запросу.',
  },
  {
    q: 'Обязательно разговаривать по видео?',
    a: 'Нет. Можно выбрать обычный аудиозвонок и общаться без камеры. Если вам удобнее видеть собеседника, выберите видео. Разрешение на камеру нужно только для видеозвонка.',
  },
  {
    q: 'Нужно ли договариваться о времени заранее?',
    a: 'Для звонка выбирайте специалиста со статусом «на линии». Когда он свободен, можно отправить вызов прямо из карточки. Если специалист занят или не в сети, выберите другого либо вернитесь позже.',
  },
  {
    q: 'Можно завершить разговор, если мне не подходит?',
    a: 'Да, в любой момент — кнопкой завершения звонка. Не нужно продолжать разговор из вежливости. Оплачивается фактическое время, а после завершения можно оставить отзыв или отправить жалобу.',
  },
];
export default function App() {
  if (window.location.pathname.startsWith('/app/reset-password')) return <PasswordRecovery confirmMode />;
  if (window.location.pathname.startsWith('/app/forgot-password')) return <PasswordRecovery />;
  if (window.location.pathname.startsWith('/app')) return <Cabinet />;
  return <Site />;
}
function Site() {
  const [menu, setMenu] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [ops, setOps] = useState<Operator[] | null>(null);
  const [cat, setCat] = useState('all');
  const [view, setView] = useState<'home' | 'pro'>(() => (location.hash === '#specialists' ? 'pro' : 'home'));
  useEffect(() => {
    getJSON<Stats>('/v1/public/stats')
      .then((s) => setOnline(s.operatorsOnline))
      .catch(() => setOnline(null));
    getJSON<Operator[]>('/v1/public/operators')
      .then(setOps)
      .catch(() => setOps([]));
  }, []);
  useEffect(() => {
    const sync = () => setView(location.hash === '#specialists' ? 'pro' : 'home');
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    if (view === 'pro') {
      window.scrollTo(0, 0);
      return;
    }
    const id = location.hash;
    if (!id || id === '#top') {
      window.scrollTo(0, 0);
      return;
    }
    requestAnimationFrame(() => document.querySelector(id)?.scrollIntoView());
  }, [view]);
  const shown = (ops ?? []).filter((o) => cat === 'all' || o.category === cat);
  const close = () => setMenu(false);
  return (
    <div className="landing-site">
      <header className="top">
        <a className="brand" href="#top" onClick={close}>
          <span className="mark" aria-hidden />
          Феникс
        </a>
        <nav className={menu ? 'open' : ''}>
          <a href="#open" onClick={close}>
            Где открыть
          </a>
          <a href="#people" onClick={close}>
            Как устроено
          </a>
          <a href="#price" onClick={close}>
            Оплата
          </a>
          <a href="#specialists" className={view === 'pro' ? 'on' : ''} onClick={close}>
            Специалистам
          </a>
          <a href="#faq" onClick={close}>
            Вопросы
          </a>
          <a href="/app">Кабинет</a>
        </nav>
        <a className="btn solid sm" href="/app">
          Начать разговор <Icon name="arrow" size={16} />
        </a>
        <button
          type="button"
          className="burger"
          aria-label={menu ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={menu}
          onClick={() => setMenu((v) => !v)}
        >
          <i />
          <i />
          <i />
        </button>
      </header>

      <main id="top">
        {view === 'pro' ? (
          <section className="pro-page" id="specialists">
            <div className="pro-hero">
              <div className="pro-hero-copy">
                <p className="kicker">
                  <i className="dot" />
                  Для специалистов
                </p>
                <h1>
                  Ваш опыт.
                  <br />
                  Ваш ритм.
                  <br />
                  <em>Ваша практика.</em>
                </h1>
                <p>
                  Помогайте людям там, где вам удобно. Вы выбираете время для консультаций и стоимость минуты
                  — Феникс помогает начать разговор.
                </p>
                <a className="btn solid" href="/app?mode=register&role=operator">
                  Стать специалистом <Icon name="arrow" size={18} />
                </a>
                <a className="pro-login" href="/app">
                  Уже с нами? Войти в кабинет
                </a>
              </div>
              <ProPreview />
            </div>
            <div className="pro-features">
              {[
                {
                  icon: 'clock',
                  title: 'График под вашу жизнь',
                  text: 'Выходите на линию, когда готовы общаться. Закончили работу — отключите приём звонков.',
                },
                {
                  icon: 'wallet',
                  title: 'Стоимость задаёте вы',
                  text: 'Укажите цену минуты в кабинете. Клиент увидит её до начала разговора.',
                },
                {
                  icon: 'phone',
                  title: 'Голос или видео',
                  text: 'Принимайте консультации в браузере. Для разговора нужны микрофон, а для видео — камера.',
                },
                {
                  icon: 'chart',
                  title: 'Всё в одном месте',
                  text: 'История звонков, длительность консультаций и начисления доступны в личном кабинете.',
                },
              ].map((item) => (
                <article key={item.title}>
                  <span>
                    <Icon name={item.icon} size={24} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
            <div className="pro-start">
              <div>
                <p className="kicker">Начните с простого</p>
                <h2>
                  От знакомства —<br />
                  <em>к первому разговору.</em>
                </h2>
                <p>Понятные шаги, чтобы настроить своё пространство для работы.</p>
              </div>
              <ol>
                {[
                  {
                    title: 'Создайте аккаунт специалиста',
                    text: 'Выберите роль специалиста при регистрации и укажите имя, почту и пароль.',
                  },
                  {
                    title: 'Расскажите о своей практике',
                    text: 'Добавьте направление, опыт и образование. Заполните возраст, пол и описание, чтобы выйти на линию.',
                  },
                  {
                    title: 'Установите ставку и выйдите на линию',
                    text: 'Проверьте доступ к микрофону и камере. Теперь можно принимать входящие звонки.',
                  },
                ].map((item, index) => (
                  <li key={item.title}>
                    <span>0{index + 1}</span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="pro-invitation">
              <div>
                <span>ВАШИ ЗНАНИЯ МОГУТ КОМУ-ТО ПОМОЧЬ</span>
                <h2>
                  Будьте рядом.
                  <br />
                  <em>Оставаясь собой.</em>
                </h2>
              </div>
              <div>
                <p>Начните с профиля. Вы сами решаете, когда быть на линии и какие условия подходят вам.</p>
                <a className="btn solid" href="/app?mode=register&role=operator">
                  Создать профиль специалиста <Icon name="arrow" size={18} />
                </a>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="kicker">
                  <i className="dot" />
                  {online && online > 0 ? `${online} на линии` : 'Живые специалисты'}
                </p>
                <h1>
                  Можно просто
                  <br />
                  <em>поговорить.</em>
                </h1>
                <p className="lead">
                  Когда хочется разобраться в себе, найти ответ или просто быть услышанным. Выберите своего
                  специалиста и поговорите голосом или по видео — в удобном для вас темпе.
                </p>
                <div className="hero-actions">
                  <a className="btn solid" href="/app">
                    Найти специалиста <Icon name="arrow" size={18} />
                  </a>
                  <a className="btn ghost" href="#people">
                    <Icon name="phone" size={17} />
                    Как это работает
                  </a>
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
              <div className="steps-heading">
                <p className="kicker">С первого шага — проще</p>
                <h2>
                  Разговор, к которому
                  <br />
                  легко прийти.
                </h2>
                <p>
                  Без долгой записи и сложных решений.
                  <br />
                  Начните с того, что важно сейчас.
                </p>
              </div>
              <div className="steps-list">
                {[
                  {
                    icon: 'search',
                    title: 'Найдите своего человека',
                    text: 'Посмотрите направления, опыт и стоимость. Выберите того, с кем хочется поговорить.',
                  },
                  {
                    icon: 'phone',
                    title: 'Начните разговор',
                    text: 'Голос или видео — как вам комфортнее. Доступные специалисты уже на линии.',
                  },
                  {
                    icon: 'clock',
                    title: 'Оставайтесь в своём темпе',
                    text: 'Платите только за время разговора. Вы сами решаете, когда его завершить.',
                  },
                ].map((step, index) => (
                  <article key={step.title}>
                    <span className="step-icon">
                      <Icon name={step.icon} size={23} />
                    </span>
                    <div>
                      <small>0{index + 1}</small>
                      <h3>{step.title}</h3>
                      <p>{step.text}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
            <OpenDesk />

            <section className="split" id="price">
              <div>
                <p className="kicker">Деньги</p>
                <h2>
                  Внимание — разговору.
                  <br />
                  <em>Всё остальное прозрачно.</em>
                </h2>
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
                  <button type="button" className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>
                    Все
                  </button>
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={cat === c.id ? 'on' : ''}
                      onClick={() => setCat(c.id)}
                    >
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
                      <b>
                        {money(o.pricePerMinute)}
                        <small>/мин</small>
                      </b>
                    </li>
                  ))}
                </ul>
                {shown.length === 0 && <p className="empty">В этой категории пока никого нет.</p>}
              </section>
            )}

            <section className="faq conversation-faq" id="faq">
              <div className="faq-intro">
                <p className="kicker">Перед первым разговором</p>
                <h2>
                  Начать бывает
                  <br />
                  <em>проще, чем кажется.</em>
                </h2>
                <p>Не нужно заранее знать все ответы. Собрали то, что поможет сделать первый шаг.</p>
                <a href="/app">
                  Посмотреть специалистов <Icon name="arrow" size={17} />
                </a>
              </div>
              <div className="faq-list">
                {faq.map((item, index) => (
                  <details key={item.q}>
                    <summary>
                      <span className="faq-number">0{index + 1}</span>
                      <span>{item.q}</span>
                      <span className="faq-plus" aria-hidden>
                        +
                      </span>
                    </summary>
                    <p>{item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-invitation">
          <div>
            <p className="kicker">В своём темпе</p>
            <h2>
              Ваш разговор
              <br />
              <em>может начаться здесь.</em>
            </h2>
          </div>
          <div>
            <p>
              Найдите человека, с которым хочется поговорить. Начните в браузере или возьмите Феникс с собой.
            </p>
            <div className="footer-actions">
              <a className="btn solid" href="/app">
                Выбрать специалиста <Icon name="arrow" size={17} />
              </a>
              <a className="footer-download" href={DOWNLOAD_URL} download>
                <Icon name="download" size={17} />
                Скачать для Android
              </a>
            </div>
          </div>
        </div>
        <div className="footer-navigation">
          <div>
            <a className="brand" href="#top">
              <span className="mark" aria-hidden />
              Феникс
            </a>
            <p>
              Живой разговор.
              <br />
              Поддержка в вашем темпе.
            </p>
          </div>
          <nav aria-label="Разделы сайта">
            <a href="/app">Личный кабинет</a>
            <a href="#people">Как проходит разговор</a>
            <a href="#price">Условия оплаты</a>
          </nav>
          <nav aria-label="Для специалистов">
            <a href="#specialists">Специалистам</a>
            <a href="/app?mode=register&role=operator">Создать профиль специалиста</a>
            <a href={DOWNLOAD_URL} download>
              Приложение для Android
            </a>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>Феникс · Сервис живых консультаций</span>
          <span>Голосом и по видео</span>
        </div>
      </footer>
    </div>
  );
}
function ProPreview() {
  const [online, setOnline] = useState(false);
  return (
    <div className="pro-preview-wrap">
      <div className="pro-preview-label">
        <Icon name="user" size={16} />
        Ваш рабочий кабинет · пример интерфейса
      </div>
      <div className="pro-preview">
        <div className="pro-preview-top">
          <span className="brand">
            <span className="mark" />
            Феникс
          </span>
          <span className="pro-preview-avatar">ВЫ</span>
        </div>
        <div className="pro-preview-welcome">
          <small>ВАША ПРАКТИКА</small>
          <h3>
            Хороший день,
            <br />
            чтобы быть полезным.
          </h3>
        </div>
        <div className={`pro-line-card ${online ? 'online' : ''}`}>
          <span className="pro-line-icon">
            <Icon name="phone" size={21} />
          </span>
          <div>
            <b>{online ? 'Вы на линии' : 'Время для себя'}</b>
            <small>{online ? 'Готовы к входящим звонкам' : 'Приём звонков выключен'}</small>
          </div>
          <button
            className="pro-toggle"
            aria-label="Демонстрация статуса на линии"
            role="switch"
            aria-checked={online}
            onClick={() => setOnline(!online)}
          >
            <i />
          </button>
        </div>
        <div className="pro-preview-panels">
          <article>
            <Icon name="wallet" size={18} />
            <small>Ваша ставка</small>
            <b>
              45 <span>₽ / мин</span>
            </b>
            <p>Вы выбираете стоимость</p>
          </article>
          <article>
            <Icon name="clock" size={18} />
            <small>Ваше время</small>
            <b>
              Без <span>расписания</span>
            </b>
            <p>Выходите, когда удобно</p>
          </article>
        </div>
        <div className="pro-preview-footer">
          <Icon name="psychology" size={18} />
          <p>
            За каждым звонком — человек,
            <br />
            которому важен ваш опыт.
          </p>
        </div>
      </div>
    </div>
  );
}
