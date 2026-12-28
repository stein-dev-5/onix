import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, DOWNLOAD_URL, categoryTitle, costFor, getJSON, money, type Operator } from './data';
import { Icon } from './icons';
import '@fontsource/lora/cyrillic-500.css';
import '@fontsource/lora/latin-500.css';
import '@fontsource/lora/cyrillic-500-italic.css';
import '@fontsource/lora/latin-500-italic.css';
import './home.css';

const homeCategories = ['repair', 'electrics', 'plumbing'];
const topics = [
  { id: 'psychology', name: 'Психология', text: 'Тревога, отношения, выгорание', categories: ['psychology'] },
  { id: 'coaching', name: 'Коучинг', text: 'Карьера, цели, перемены', categories: ['coaching'] },
  { id: 'law', name: 'Право', text: 'Семья, жильё, документы', categories: ['law'] },
  {
    id: 'home',
    name: 'Дом и ремонт',
    text: 'Ремонт, электрика, сантехника',
    categories: homeCategories,
  },
];

const questions = [
  [
    'Я не знаю, с чего начать разговор. Что сказать?',
    'Расскажите о последней ситуации, которая вас задела. Можно начать с одной фразы — «Я не понимаю, почему так устал». Дальше специалист поможет уточнить вопрос.',
  ],
  [
    'Можно поговорить без камеры?',
    'Да. Выберите голосовой звонок и разрешите доступ к микрофону. Если удобнее писать, найдите специалиста, который принимает сообщения.',
  ],
  [
    'Как понять, подходит ли мне специалист?',
    'Посмотрите, с какими вопросами он работает, и сравните опыт и стоимость. В начале разговора можно спросить, как он предлагает разбирать именно вашу ситуацию.',
  ],
  [
    'Что будет, если я захочу прерваться?',
    'Звонок можно завершить в любой момент. С баланса спишется стоимость уже прошедших секунд. Если средств не хватит на продолжение, звонок завершится автоматически.',
  ],
  [
    'Нужно ли устанавливать приложение?',
    'Кабинет, звонки и чаты доступны в браузере на телефоне и компьютере. Для Android также есть приложение. Версия для iPhone пока в разработке.',
  ],
];

type Profile = Operator & {
  verificationStatus?: string;
  acceptsCalls?: boolean;
  acceptsChat?: boolean;
  pricePerMessage?: number;
};
type SelectTopic = (id: string) => void;

function Logo() {
  return (
    <a className="fh-logo" href="#top">
      <img src="/favicon.svg" width="50" height="50" alt="" />
      Феникс
    </a>
  );
}

function Navigation({ pro }: { pro: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [expanded]);
  return (
    <header
      ref={header}
      className="fh-header"
      onKeyDown={(event) => {
        if (expanded && event.key === 'Escape') {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
    >
      <div className="fh-width fh-bar">
        <Logo />
        <nav
          id="home-nav"
          aria-label="Основное меню"
          data-expanded={expanded}
          onClick={() => setExpanded(false)}
        >
          <a href="#live">Направления</a>
          <a href={pro ? '#specialists-people' : '#people'}>{pro ? 'Как начать' : 'Как это работает'}</a>
          <a href={pro ? '#specialists-price' : '#price'}>{pro ? 'Оплата' : 'Стоимость'}</a>
          <a href="#specialists" aria-current={pro ? 'page' : undefined}>
            Специалистам
          </a>
          <a href={pro ? '#specialists-faq' : '#faq'}>Вопросы</a>
          <a className="fh-nav-app" href={pro ? '#specialists-open' : '#open'}>
            Приложение
          </a>
        </nav>
        <a className="fh-account" href="/app" aria-label="Личный кабинет">
          <Icon name="user" size={18} />
          <span>Личный кабинет</span>
        </a>
        <button
          ref={toggle}
          className="fh-menu"
          aria-label={expanded ? 'Закрыть меню' : 'Открыть меню'}
          aria-controls="home-nav"
          aria-expanded={expanded}
          onClick={(event) => {
            setExpanded(!expanded);
            if (!expanded && event.detail === 0) {
              requestAnimationFrame(() => header.current?.querySelector<HTMLAnchorElement>('nav a')?.focus());
            }
          }}
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden
          >
            <path d={expanded ? 'M5 5l14 14M5 19 19 5' : 'M2 5h20M2 12h20M2 19h20'} />
          </svg>
        </button>
      </div>
    </header>
  );
}

const specialistQuestions = [
  [
    'Обязательно ли подтверждать квалификацию?',
    'После ИИ-проверки анкета видна в каталоге со статусом «Не подтверждён». Для отметки «Подтверждён» и вывода средств отправьте документы администратору. На время проверки можно оставаться на линии. Размер комиссии одинаков для обоих статусов.',
  ],
  [
    'Что указать в анкете?',
    'Выберите направление, опишите свой опыт и образование. Укажите, с какими вопросами к вам можно обращаться. Добавьте фото и короткое голосовое знакомство.',
  ],
  [
    'Можно принимать только сообщения?',
    'Да. В тарифах оставьте включённым только чат и укажите цену за каждые начатые 500 символов сообщения клиента. Ваши ответы для клиента бесплатны.',
  ],
  [
    'Как рассчитывается доход?',
    'После ответа на звонок стоимость рассчитывается по секундам. В чате оплачиваются сообщения клиента. Из каждой суммы сервис удерживает комиссию, а начисления можно проверить в разделе «Доход».',
  ],
  [
    'Как сделать перерыв?',
    'Завершите консультацию и нажмите «Уйти с линии» в кабинете. Когда будете готовы принимать новые звонки, снова выйдите на линию.',
  ],
];
const registration = '/app?mode=register&role=operator';
function Intro({ select, pro }: { select: SelectTopic; pro: boolean }) {
  const art = pro ? 'practice' : 'listen';
  return (
    <section className="fh-intro" aria-labelledby="fh-title">
      <div className="fh-width">
        <div className="fh-intro-copy">
          <p className="fh-label">
            <svg
              width="34"
              height="26"
              viewBox="0 0 34 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M2 11v4m5-8v12m5-16v20m5-14v8m5-12v16m5-13v10m5-7v4" />
            </svg>
            {pro ? 'Специалистам' : 'Онлайн-консультации'}
          </p>
          {pro ? (
            <>
              <h1 id="fh-title" className="fh-practice-title">
                Ведите приём
                <br />
                <em>онлайн.</em>
              </h1>
              <p className="fh-description">
                Сами выбирайте время и стоимость консультаций. Принимайте звонки, общайтесь по видео или
                отвечайте в чате.
              </p>
              <div className="fh-actions">
                <a className="fh-primary" href={registration}>
                  Создать анкету <Icon name="arrow" size={21} />
                </a>
                <a className="fh-text-link" href="/app">
                  Войти в кабинет
                </a>
              </div>
            </>
          ) : (
            <>
              <h1 id="fh-title">
                Здесь вас
                <br />
                <em>услышат.</em>
              </h1>
              <p className="fh-description">
                Обсудите то, что вас волнует, с психологом или другим специалистом. Голосом, по видео или
                в чате.
              </p>
              <div className="fh-actions">
                <button className="fh-primary" aria-haspopup="dialog" onClick={() => select('all')}>
                  Выбрать специалиста <Icon name="arrow" size={21} />
                </button>
                <a className="fh-text-link" href="#open">
                  <Icon name="download" size={19} />
                  Приложение
                </a>
              </div>
            </>
          )}{' '}
        </div>
      </div>
      <img
        className="fh-art"
        src={`/home/${art}.webp`}
        srcSet={`/home/${art}-small.webp 828w, /home/${art}.webp 1536w`}
        sizes="(max-width: 720px) 100vw, 61vw"
        width="1536"
        height="1024"
        fetchPriority="high"
        alt=""
      />
    </section>
  );
}

function Directions({ select }: { select: SelectTopic }) {
  return (
    <section className="fh-width fh-directions" id="live">
      <div className="fh-heading">
        <h2>С чем вам помочь?</h2>
        <button className="fh-text-link" aria-haspopup="dialog" onClick={() => select('all')}>
          Все специалисты <Icon name="arrow" size={20} />
        </button>
      </div>
      <div className="fh-choices">
        {topics.map((topic) => (
          <button
            key={topic.id}
            className="fh-choice"
            onClick={() => select(topic.id)}
            aria-haspopup="dialog"
          >
            <span className="fh-object" aria-hidden />
            <span className="fh-diagonal">
              <Icon name="arrow" size={21} />
            </span>
            <strong>{topic.name}</strong>
            <span>{topic.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Person({ profile }: { profile: Profile }) {
  const available = profile.online && !profile.busy;
  const previewOnly = profile.acceptsCalls === false && profile.acceptsChat === false;
  const chatOnly = profile.acceptsCalls === false && profile.acceptsChat;
  return (
    <li className="fh-person">
      <span className="fh-avatar">
        {profile.avatarUri ? <img src={profile.avatarUri} alt="" loading="lazy" /> : profile.name[0]}
      </span>
      <div>
        <h3>{profile.name}</h3>
        <span className="fh-status" data-available={available}>
          {categoryTitle(profile.category)} ·{' '}
          {profile.busy ? 'Сейчас занят' : available ? 'В сети' : 'Не в сети'}
        </span>
        {!previewOnly && (
          <div>
            <span className="qualification" data-approved={profile.verificationStatus === 'approved'}>
              {profile.verificationStatus === 'approved' ? (
                <>
                  <Icon name="shield" size={15} /> Квалификация подтверждена
                </>
              ) : (
                'Квалификация не подтверждена'
              )}
            </span>
          </div>
        )}
        <div className="fh-info">
          {profile.rating > 0 && (
            <span>
              <Icon name="star" size={14} fill />
              {profile.rating.toFixed(1)}
            </span>
          )}
          {!!profile.experienceYears && <span>Стаж — {profile.experienceYears} г.</span>}
        </div>
        {profile.about && <p>{profile.about}</p>}
        <div className="fh-rates">
          {previewOnly && <span>Только просмотр</span>}
          {profile.acceptsCalls !== false && <span>{money(profile.pricePerMinute)}/мин</span>}
          {profile.acceptsChat && profile.pricePerMessage != null && (
            <span>{money(profile.pricePerMessage)} за 500 знаков</span>
          )}
        </div>
        {available && !previewOnly && (
          <a
            className="fh-text-link"
            href={chatOnly ? '/app/chats?operator=' + encodeURIComponent(profile.id) : '/app'}
          >
            {chatOnly ? 'Открыть чат' : 'К звонкам в кабинете'}
            <Icon name="arrow" size={17} />
          </a>
        )}
      </div>
    </li>
  );
}

function Directory({ initial, close }: { initial: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(initial);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    let active = true;
    getJSON<Profile[]>('/v1/public/operators?limit=24')
      .then((list) => {
        if (!Array.isArray(list)) throw new Error('Не удалось получить список специалистов');
        if (active) setProfiles(list);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const group = topics.find((topic) => topic.id === filter);
  const shown = profiles?.filter(
    (person) =>
      (filter === 'all' ||
        (group ? group.categories.includes(person.category) : filter === person.category)) &&
      [person.name, person.about, categoryTitle(person.category)]
        .join(' ')
        .toLocaleLowerCase('ru')
        .includes(query.trim().toLocaleLowerCase('ru')),
  );
  return (
    <dialog
      ref={dialog}
      className="fh-directory"
      aria-labelledby="fh-dialog-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="fh-directory-body">
        <div className="fh-heading">
          <h2 id="fh-dialog-title">Специалисты</h2>
          <button className="fh-close" aria-label="Закрыть каталог" onClick={close}>
            ×
          </button>
        </div>
        <div className="fh-filter">
          <label>
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="Поиск специалиста"
              placeholder="Имя или тема"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select aria-label="Направление" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">Все направления</option>
            {topics.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
            {CATEGORIES.filter((item) => homeCategories.includes(item.id)).map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
        <div role="status">
          {error && (
            <p className="fh-notice">
              Не удалось загрузить анкеты.{' '}
              <button
                className="fh-text-link"
                onClick={() => {
                  setError(false);
                  setAttempt(attempt + 1);
                }}
              >
                Попробовать снова
              </button>
            </p>
          )}
          {!error && !profiles && <p className="fh-notice">Загружаем анкеты…</p>}
          {shown?.length === 0 && (
            <p className="fh-notice">
              В подборке нет подходящих анкет.{' '}
              <button
                className="fh-text-link"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
              >
                Сбросить фильтры
              </button>
            </p>
          )}
        </div>
        <ul>
          {shown?.map((person) => (
            <Person key={person.id} profile={person} />
          ))}
        </ul>
        <a className="fh-primary" href="/app">
          Каталог в кабинете <Icon name="arrow" size={19} />
        </a>
      </div>
    </dialog>
  );
}

function Pricing({ pro }: { pro: boolean }) {
  const [chat, setChat] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [characters, setCharacters] = useState(350);
  const value = chat ? characters : minutes;
  const cost = chat ? Math.ceil(characters / 500) * 3000 : costFor(4500, minutes * 60);
  return (
    <section className="fh-cost" id={pro ? 'specialists-price' : 'price'}>
      <div className="fh-width fh-pair">
        <div>
          {pro ? (
            <>
              <h2>Как считается оплата</h2>
              <p>
                В кабинете вы задаёте два тарифа — за минуту звонка и за каждые начатые 500 символов сообщения
                клиента.
              </p>
              <p>
                Попробуйте изменить {chat ? 'длину сообщения' : 'длительность разговора'}. В примере показана
                сумма до вычета комиссии сервиса.
              </p>
            </>
          ) : (
            <>
              <h2>Сколько это стоит?</h2>
              <p>Специалист указывает тариф в анкете. Проверьте его перед звонком или отправкой сообщения.</p>
              <p>
                {chat
                  ? 'Каждые начатые 500 символов вашего сообщения оплачиваются отдельно. За ответы специалиста вы не платите.'
                  : 'Оплата начинается после ответа. Стоимость считается по секундам, поэтому вы сами выбираете, когда закончить разговор.'}
              </p>
            </>
          )}
        </div>
        <div className="fh-calculator">
          <div className="fh-switch">
            <button aria-pressed={!chat} onClick={() => setChat(false)}>
              Звонок
            </button>
            <button aria-pressed={chat} onClick={() => setChat(true)}>
              Чат
            </button>
          </div>
          <label htmlFor="fh-size">
            {chat ? 'Длина сообщения' : 'Длительность'}
            <b>
              {value} {chat ? 'зн.' : 'мин'}
            </b>
          </label>
          <input
            id="fh-size"
            type="range"
            min="1"
            max={chat ? 2000 : 60}
            value={value}
            onChange={(event) => (chat ? setCharacters : setMinutes)(event.target.valueAsNumber)}
          />
          <div className="fh-total">
            <span>
              Пример расчёта
              <br />
              {chat ? '30 ₽ за 500 знаков' : '45 ₽ за минуту'}
            </span>
            <output htmlFor="fh-size">{money(cost)}</output>
          </div>
        </div>
      </div>
    </section>
  );
}

function Guide({ pro }: { pro: boolean }) {
  const steps = pro
    ? [
        [
          'Заполните анкету',
          'Укажите направление, образование и опыт. Расскажите, с какими задачами вы помогаете.',
        ],
        [
          'Пройдите ИИ-проверку',
          'Добавьте фото, голосовую визитку и описание. Нажмите «Проверить и опубликовать». После успешной проверки можно консультировать.',
        ],
        [
          'Настройте тарифы',
          'Выберите форматы консультаций и укажите цены. Чтобы начать принимать звонки, нажмите «Выйти на линию».',
        ],
      ]
    : [
        ['Выберите специалиста', 'Посмотрите, с чем он работает, и сравните условия в анкетах.'],
        ['Войдите в кабинет', 'Проверьте баланс и выберите доступный формат — звонок, видео или чат.'],
        ['Начните с главного', 'Задайте вопрос своими словами. Завершить разговор можно в любой момент.'],
      ];
  return (
    <section className="fh-width fh-pair fh-guide" id={pro ? 'specialists-people' : 'people'}>
      <h2>
        {pro ? (
          <>
            До первого
            <br />
            <em>приёма</em>
          </>
        ) : (
          <>
            Как проходит
            <br />
            <em>консультация</em>
          </>
        )}
      </h2>
      <ol>
        {steps.map(([title, copy], index) => (
          <li key={title}>
            <span>0{index + 1}</span>
            <div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Access({ pro }: { pro: boolean }) {
  const [missing, setMissing] = useState(false);
  const [checking, setChecking] = useState(false);
  async function download() {
    setChecking(true);
    try {
      const response = await fetch(DOWNLOAD_URL, { headers: { Range: 'bytes=0-0' } });
      await response.body?.cancel();
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error();
      setMissing(false);
      const link = document.createElement('a');
      link.href = DOWNLOAD_URL;
      link.download = 'Fenix.apk';
      link.click();
    } catch {
      setMissing(true);
    } finally {
      setChecking(false);
    }
  }
  return (
    <section className="fh-width fh-access" id={pro ? 'specialists-open' : 'open'}>
      <div>
        <h2>Феникс с собой</h2>
        <p>Общайтесь в приложении для Android или откройте кабинет в браузере на любом устройстве.</p>
      </div>
      <div>
        <div className="fh-actions">
          <button className="fh-primary" onClick={download} disabled={checking}>
            <Icon name="android" size={21} />
            {checking ? 'Проверяем файл…' : 'Скачать для Android'}
          </button>
          <a className="fh-text-link" href="/app">
            В браузере <Icon name="arrow" size={18} />
          </a>
        </div>
        {missing && (
          <p className="fh-notice" role="status">
            Загрузка сейчас недоступна. Можно войти через браузер.
          </p>
        )}
      </div>
    </section>
  );
}

export default function Home({ pro }: { pro: boolean }) {
  const [topic, setTopic] = useState<string | null>(null);
  return (
    <div className="fh" id="top">
      <Navigation pro={pro} />
      <main>
        <Intro select={setTopic} pro={pro} />
        {!pro && <Directions select={setTopic} />}
        <Guide pro={pro} />
        <Pricing pro={pro} />
        <section id={pro ? 'specialists-faq' : 'faq'} className="fh-width fh-pair fh-questions">
          <h2>Частые вопросы</h2>
          <div>
            {(pro ? specialistQuestions : questions).map(([question, answer]) => (
              <details key={question} name="home-faq">
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <Access pro={pro} />
      </main>
      <footer>
        <div className="fh-width">
          <Logo />
          <a href="#live">Направления</a>
          <a href="#specialists" aria-current={pro ? 'page' : undefined}>
            Специалистам
          </a>
          <a href="/app">Личный кабинет</a>
          <a href={pro ? '#specialists' : '#top'}>Наверх ↑</a>
        </div>
      </footer>
      {topic && <Directory initial={topic} close={() => setTopic(null)} />}
    </div>
  );
}
