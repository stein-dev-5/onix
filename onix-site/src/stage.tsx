import { useState } from 'react'
import { CATEGORIES, DOWNLOAD_URL } from './data'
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

type Choice = { label: string; you: string; them: string; step: number }
type Topic = { id: string; label: string; art: string; ask: string; choices: Choice[] }

const scenes: { id: string; name: string; rate: number; tone: string; topics: Topic[] }[] = [
  {
    id: 'psychology', name: 'Анна', rate: 45, tone: 'peach',
    topics: [
      { id: 'anxiety', label: 'Тревога', art: 'anxiety', ask: 'Что сильнее прямо сейчас?', choices: [
        { label: 'Сердце колотится', you: 'Перед сном сердце колотится уже неделю.', them: 'Четыре секунды выдох. Тело отпускает раньше, чем мысли.', step: 1 },
        { label: 'Не выключается голова', you: 'Не могу остановить мысли.', them: 'Одна фраза, которая крутится. Остальное пока не трогаем.', step: 2 },
      ]},
      { id: 'burn', label: 'Выгорание', art: 'burn', ask: 'С чего начинается утро?', choices: [
        { label: 'Не открываю почту', you: 'Утром не могу открыть почту.', them: 'Не решение уволиться. Одна задача, которую откладываете третий день.', step: 1 },
        { label: 'Хочу уйти', you: 'Кажется, работа кончилась.', them: 'Это вывод. Сначала назовите, что именно не открывается.', step: 2 },
      ]},
      { id: 'rel', label: 'Отношения', art: 'rel', ask: 'С какой фразы началось?', choices: [
        { label: '«Тебе всё равно»', you: 'Я сказала: тебе вообще всё равно.', them: 'Это уже вывод. Что было сказано до него?', step: 1 },
        { label: 'Из-за ерунды', you: 'Поссорились из-за пустяка.', them: 'Пустяк — повод. Повторите одну фразу, не всю ссору.', step: 2 },
      ]},
    ],
  },
  {
    id: 'coaching', name: 'Илья', rate: 40, tone: 'sand',
    topics: [
      { id: 'job', label: 'Смена работы', art: 'job', ask: 'Что уже умеете, без должности?', choices: [
        { label: 'Собираю людей', you: 'Умею собирать людей и доводить сроки.', them: 'Это роль. Одна компания, куда это можно принести на этой неделе.', step: 1 },
        { label: 'Не знаю куда', you: 'Хочу уйти и не вижу куда.', them: 'Куда — второй шаг. Сначала список того, за что вам уже платили.', step: 2 },
      ]},
      { id: 'goal', label: 'Цель', art: 'goal', ask: 'Что можно сделать завтра, не за год?', choices: [
        { label: 'Двадцать минут', you: 'Двадцать минут после работы.', them: 'Запишите время, не вид спорта. Завтра проверим, было ли оно.', step: 1 },
        { label: 'Снова сорвусь', you: 'Год обещаю и срываюсь.', them: 'План на год здесь не нужен. Одна клетка в календаре.', step: 2 },
      ]},
      { id: 'mot', label: 'Мотивация', art: 'mot', ask: 'В какой момент бросаете?', choices: [
        { label: 'На третий день', you: 'Бросаю, когда никто не спрашивает.', them: 'Нужен один человек, которому вы отчитываетесь. Не сила воли.', step: 1 },
        { label: 'Когда скучно', you: 'Становится скучно и я пропадаю.', them: 'Скука — место работы. Кому скажете завтра, что сделали?', step: 2 },
      ]},
    ],
  },
  {
    id: 'law', name: 'Дмитрий', rate: 60, tone: 'sage',
    topics: [
      { id: 'flat', label: 'Жильё', art: 'flat', ask: 'Что написано про залог?', choices: [
        { label: 'Месяц, договор на год', you: 'Залог — месяц, договор на год.', them: 'Претензия в двух абзацах. Папку документов пока не заказываем.', step: 1 },
        { label: 'Договора нет', you: 'Письменного договора нет.', them: 'Тогда переписка и перевод. Это и есть доказательство, не папка.', step: 2 },
      ]},
      { id: 'family', label: 'Семья', art: 'family', ask: 'Квартиру купили в браке?', choices: [
        { label: 'Да, оформлена на меня', you: 'Покупали в браке, оформлена на меня.', them: 'Оформление не решает. Делим факт покупки в браке.', step: 1 },
        { label: 'До брака', you: 'Купила до брака.', them: 'Тогда смотрим, не вкладывали ли в неё общие деньги. Это другой риск.', step: 2 },
      ]},
      { id: 'shop', label: 'Покупка', art: 'shop', ask: 'Чек ещё есть?', choices: [
        { label: 'Чек в почте', you: 'Неделю назад, чек на почте.', them: 'Шанс есть. Завтра письменная претензия, не спор на кассе.', step: 1 },
        { label: 'Чека нет', you: 'Чек выкинул.', them: 'Подойдёт выписка банка. Назовите дату и магазин.', step: 2 },
      ]},
    ],
  },
  {
    id: 'plumbing', name: 'Сергей', rate: 35, tone: 'lilac',
    topics: [
      { id: 'leak', label: 'Протечка', art: 'leak', ask: 'Откуда капает?', choices: [
        { label: 'Из гайки на шланге', you: 'Капает из гайки под мойкой.', them: 'Перекройте вентиль и подтяните гайку от руки. Если сухо — выезд не нужен.', step: 1 },
        { label: 'Из трубы в стене', you: 'Мокро на стене, стыка не вижу.', them: 'Вентиль всё равно перекройте. Это уже выезд, не подсказка.', step: 2 },
      ]},
      { id: 'clog', label: 'Засор', art: 'clog', ask: 'Стоит только у вас?', choices: [
        { label: 'У соседей сухо', you: 'Снизу сухо, у меня вода стоит.', them: 'Сифон. Покажу, как снять стаканчик, химию не лейте.', step: 1 },
        { label: 'Стояк общий', you: 'У соседей тоже стоит.', them: 'Это стояк. В управляющую, не в бутылку с гелем.', step: 2 },
      ]},
      { id: 'tap', label: 'Смеситель', art: 'tap', ask: 'Какой кран?', choices: [
        { label: 'Один рычаг', you: 'Рычаг один, снизу крышка.', them: 'Картридж. Снимем размер по видео и только потом купите.', step: 1 },
        { label: 'Две кран-буксы', you: 'Две ручки, гудит одна.', them: 'Букса, не весь смеситель. Какая сторона гудит?', step: 2 },
      ]},
    ],
  },
  {
    id: 'electrics', name: 'Олег', rate: 40, tone: 'sand',
    topics: [
      { id: 'breaker', label: 'Автомат', art: 'breaker', ask: 'Что включили перед щелчком?', choices: [
        { label: 'Чайник', you: 'Выбивает, когда включаю чайник.', them: 'Чайник выключите и не включайте. Щиток руками не вскрываем.', step: 1 },
        { label: 'Само, без приборов', you: 'Щёлкает, даже когда всё выключено.', them: 'Тогда линия. Автомат не поднимайте пачкой, нужен мастер сегодня.', step: 2 },
      ]},
      { id: 'socket', label: 'Розетка', art: 'socket', ask: 'Она тёплая или искрит?', choices: [
        { label: 'Тёплая', you: 'Греется, искр не видел.', them: 'Вилку выньте. Этим пользоваться нельзя, мастер сегодня.', step: 1 },
        { label: 'Искрит', you: 'Видел искру.', them: 'Не вставляйте ничего. Автомат этой комнаты вниз, если знаете какой.', step: 2 },
      ]},
      { id: 'light', label: 'Свет', art: 'light', ask: 'Лампу уже меняли?', choices: [
        { label: 'Менял, не помогло', you: 'Лампа новая, света нет.', them: 'Щиток не трогаем. Дальше выключатель, по видео.', step: 1 },
        { label: 'Ещё не менял', you: 'Лампа старая.', them: 'Сначала лампа. Если и новая молчит — тогда выключатель.', step: 2 },
      ]},
    ],
  },
  {
    id: 'repair', name: 'Ксения', rate: 30, tone: 'peach',
    topics: [
      { id: 'door', label: 'Дверь', art: 'door', ask: 'Где зазор больше?', choices: [
        { label: 'Сверху', you: 'Сверху зазор больше, язычок не попадает.', them: 'Просела верхняя петля. Её подтянуть проще, чем менять замок.', step: 1 },
        { label: 'Снизу цепляет', you: 'Снизу дверь цепляет пол.', them: 'Та же петля, только смотрим нижний угол. Замок пока не трогаем.', step: 2 },
      ]},
      { id: 'furniture', label: 'Мебель', art: 'furniture', ask: 'Шкаф к стене притянут?', choices: [
        { label: 'Просто стоит', you: 'Стоит на ламинате, ничем не закреплён.', them: 'Одна планка к стене. Выезд на час, не разборка шкафа.', step: 1 },
        { label: 'Уже на планке', you: 'Планка есть, а он всё равно ходит.', them: 'Планка отошла от стены, не от шкафа. Покажите крепёж.', step: 2 },
      ]},
      { id: 'washer', label: 'Техника', art: 'washer', ask: 'Фильтр снизу смотрели?', choices: [
        { label: 'Нашёл крышку', you: 'Крышка справа внизу.', them: 'Подставьте таз и выкрутите. Пойдёт мусор — мастер не нужен.', step: 1 },
        { label: 'Не нахожу', you: 'Крышки не вижу.', them: 'Пришлите фото низа машины. Часто она за панелью.', step: 2 },
      ]},
    ],
  },
]

function rub(kopecks: number) {
  return new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(kopecks / 100) + ' ₽'
}

export function TalkDesk() {
  const [cat, setCat] = useState(scenes[0].id)
  const scene = scenes.find((s) => s.id === cat) ?? scenes[0]
  const meta = CATEGORIES.find((c) => c.id === cat)
  const [topicId, setTopicId] = useState(scene.topics[0].id)
  const topic = scene.topics.find((t) => t.id === topicId) ?? scene.topics[0]
  const example = topic.choices[0]
  const exampleSeconds = 272
  const billed = Math.ceil((scene.rate * 100 * exampleSeconds) / 60)

  const select = (nextCat: string, nextTopic: string) => {
    setCat(nextCat)
    setTopicId(nextTopic)
  }

  return (
    <section className="talk" id="people" aria-label="Направления">
      <div className="talk-heading">
        <div>
          <p className="kicker">Живой разговор</p>
          <h2>Не знаете, с чего начать? Начните с разговора</h2>
        </div>
        <p>Выберите ситуацию — покажем, с кем можно её обсудить, как начать разговор и сколько он будет стоить.</p>
      </div>

      <div className="talk-studio">
        <div className="talk-categories" role="tablist" aria-label="Выберите направление">
          {scenes.map((item, index) => (
            <button
              key={item.id}
              id={`talk-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={cat === item.id}
              aria-controls="talk-panel"
              className={cat === item.id ? 'on' : ''}
              onClick={() => select(item.id, item.topics[0].id)}
            >
              <span className="talk-category-icon"><Icon name={item.id} size={21} /></span>
              <span><b>{CATEGORIES.find((c) => c.id === item.id)?.title}</b><small>{item.name} · от {item.rate} ₽/мин</small></span>
              <span className="talk-index">0{index + 1}</span>
            </button>
          ))}
        </div>

        <div
          className="talk-workspace"
          id="talk-panel"
          role="tabpanel"
          aria-labelledby={`talk-tab-${cat}`}
          key={cat}
        >
          <div className="talk-context">
            <span className="talk-overline">С чем пришли?</span>
            <h3>{topic.ask}</h3>
            <p className="talk-description">{meta?.text}</p>
            <div className="talk-topics" aria-label="Выберите тему">
              {scene.topics.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === topic.id}
                  className={item.id === topic.id ? 'on' : ''}
                  onClick={() => select(cat, item.id)}
                >
                  {item.label}<Icon name="arrow" size={15} />
                </button>
              ))}
            </div>
            <div className="talk-starter">
              <small>Можно начать с фразы</small>
              <p>«{example.you}»</p>
            </div>
            <div className="talk-context-bottom">
              <p><Icon name="video" size={19} /> Голосом или по видео — как вам спокойнее</p>
              <span><Icon name="star" size={16} /> Анкета и отзывы доступны до звонка</span>
            </div>
          </div>

          <div className="talk-console" aria-label={`Пример стоимости разговора со специалистом ${scene.name}`}>
            <div className="talk-console-head">
              <span><Icon name="wallet" size={15} /> Пример списания</span>
              <b>04:32</b>
            </div>
            <div className="talk-person">
              <div className="talk-portrait">
                <i /><i />
                <span className={`avatar ${scene.tone}`}>{scene.name.slice(0, 1)}</span>
                <span className="talk-person-icon"><Icon name={scene.id} size={20} /></span>
              </div>
              <h3>{scene.name}</h3>
              <p>{meta?.title} · {scene.rate} ₽/мин</p>
              <div className="talk-wave" aria-hidden>
                {Array.from({ length: 17 }, (_, index) => <i key={index} />)}
              </div>
            </div>

            <div className="talk-receipt">
              <div><span>Длительность разговора</span><b>4 мин 32 сек</b></div>
              <div><span>Списание по секундам</span><b>{scene.rate} ₽ / 60 сек</b></div>
              <p>{scene.rate} ₽ ÷ 60 сек × {exampleSeconds} сек = {rub(billed)}</p>
            </div>

            <div className="talk-console-bottom">
              <div><small>Итого за такой разговор</small><b>{rub(billed)}</b></div>
              <a className="talk-action" href="/app">Открыть каталог <Icon name="arrow" size={17} /></a>
            </div>
            <p className="talk-receipt-note"><Icon name="check" size={14} /> Завершили звонок — списания остановились</p>
          </div>
        </div>
      </div>
    </section>
  )
}
