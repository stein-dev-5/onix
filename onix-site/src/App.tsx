import { PasswordRecovery } from './cabinet/workflows';
import { useEffect, useState } from 'react';
import Cabinet from './cabinet/Cabinet';
import { DOWNLOAD_URL } from './data';
import Home from './Home';
import { Icon } from './icons';
import './landing.css';
import './palette.css';
export default function App() {
  if (window.location.pathname.startsWith('/app/reset-password')) return <PasswordRecovery confirmMode />;
  if (window.location.pathname.startsWith('/app/forgot-password')) return <PasswordRecovery />;
  if (window.location.pathname.startsWith('/app')) return <Cabinet />;
  return <Site />;
}
function Site() {
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<'home' | 'pro'>(() => (location.hash === '#specialists' ? 'pro' : 'home'));
  useEffect(() => {
    const sync = () => {
      setMenu(false);
      setView(location.hash === '#specialists' ? 'pro' : 'home');
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    if (view === 'pro') {
      window.scrollTo(0, 0);
      return;
    }
    const id = location.hash.slice(1);
    if (!id || id === 'top') {
      window.scrollTo(0, 0);
      return;
    }
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, [view]);
  if (view === 'home') return <Home />;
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
          <a href="#specialists" className="on" onClick={close}>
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
                Помогайте людям там, где вам удобно. Вы выбираете время для консультаций и стоимость минуты —
                Феникс помогает начать разговор.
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
