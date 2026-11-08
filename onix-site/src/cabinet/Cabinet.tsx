import { useEffect, useRef, useState } from 'react'
import {
  api,
  openSocket,
  rub,
  setToken,
  token,
  type Call,
  type Join,
  type Started,
  type Tx,
  type User,
} from './api'
import './cabinet.css'
import { PeerCall, type Signal } from './peer'

const CATS: Record<string, string> = {
  psychology: 'Психология',
  coaching: 'Коучинг',
  plumbing: 'Сантехника',
  electrics: 'Электрика',
  repair: 'Ремонт',
  law: 'Право',
}

type Screen = 'home' | 'profile' | 'wallet' | 'call'

function page(): Screen {
  const p = location.pathname
  if (p.startsWith('/app/profile')) return 'profile'
  if (p.startsWith('/app/wallet')) return 'wallet'
  if (p.startsWith('/app/call/')) return 'call'
  return 'home'
}

export default function Cabinet() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>(page)
  const [incoming, setIncoming] = useState<Call | null>(null)
  const [live, setLive] = useState<{ call: Call; join: Join; offerer: boolean } | null>(null)
  const peer = useRef<PeerCall | null>(null)

  const go = (next: Screen, path: string) => {
    history.pushState(null, '', path)
    setScreen(next)
  }

  useEffect(() => {
    const onPop = () => setScreen(page())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (!token()) {
      setReady(true)
      return
    }
    api<User>('GET', '/v1/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (!user) return
    return openSocket((type, data) => {
      if (type === 'call.incoming') setIncoming(data as Call)
      if (type === 'call.canceled' || type === 'call.missed' || type === 'call.ended') {
        const c = data as Call
        setIncoming((cur) => (cur?.id === c.id ? null : cur))
      }
      if (type === 'balance.updated') {
        const b = data as { balance?: number }
        if (typeof b.balance === 'number') setUser((u) => (u ? { ...u, balance: b.balance } : u))
      }
      if (type === 'signal') peer.current?.onSignal(data as Signal)
      if (type === 'call.accepted') {
        const c = data as Call
        setLive((cur) => (cur && cur.call.id === c.id ? { ...cur, call: c } : cur))
        peer.current?.setActive(true)
      }
      if (type === 'call.billed') {
        const d = data as { call: Call; balance?: number }
        setLive((cur) => (cur && cur.call.id === d.call.id ? { ...cur, call: d.call } : cur))
        if (typeof d.balance === 'number') setUser((u) => (u ? { ...u, balance: d.balance } : u))
      }
      if (type === 'call.ended' || type === 'call.declined') {
        const c = data as Call
        setLive((cur) => (cur && cur.call.id === c.id ? { ...cur, call: c } : cur))
      }
    })
  }, [user?.id])

  const logout = () => {
    setToken(null)
    setUser(null)
    peer.current?.stop()
    location.href = '/'
  }

  if (!ready) {
    return (
      <div className="cab">
        <p className="cab-main">Открываем кабинет…</p>
      </div>
    )
  }
  if (!user) return <Auth onUser={setUser} />

  return (
    <div className="cab">
      <header className="cab-bar">
        <a className="brand" href="/">
          <span className="mark" aria-hidden />
          Феникс
        </a>
        <nav>
          <button className={screen === 'home' ? 'link on' : 'link'} onClick={() => go('home', '/app')}>
            {user.role === 'operator' ? 'Кабинет' : 'Каталог'}
          </button>
          <button className={screen === 'wallet' ? 'link on' : 'link'} onClick={() => go('wallet', '/app/wallet')}>
            {user.role === 'operator' ? 'Доход' : 'Баланс'}
          </button>
          <button className={screen === 'profile' ? 'link on' : 'link'} onClick={() => go('profile', '/app/profile')}>
            Профиль
          </button>
          <button className="link" onClick={logout}>
            Выйти
          </button>
        </nav>
      </header>
      <main className="cab-main">
        {incoming && screen !== 'call' ? (
          <div className="banner">
            <div>
              <b>{incoming.clientName || 'Клиент'}</b> звонит · {incoming.kind === 'video' ? 'видео' : 'голос'}
            </div>
            <div className="row">
              <button className="tiny" onClick={() => decline(incoming.id).then(() => setIncoming(null))}>
                Отклонить
              </button>
              <button
                className="btn solid sm"
                onClick={() =>
                  accept(incoming.id).then((s) => {
                    setIncoming(null)
                    setLive({ call: s.call, join: s.join, offerer: false })
                    go('call', `/app/call/${s.call.id}`)
                  })
                }
              >
                Ответить
              </button>
            </div>
          </div>
        ) : null}
        {screen === 'home' && user.role !== 'operator' ? (
          <Catalog
            user={user}
            onCall={(s) => {
              setLive({ call: s.call, join: s.join, offerer: true })
              go('call', `/app/call/${s.call.id}`)
            }}
          />
        ) : null}
        {screen === 'home' && user.role === 'operator' ? <OperatorHome user={user} onUser={setUser} /> : null}
        {screen === 'wallet' ? <Wallet user={user} onUser={setUser} /> : null}
        {screen === 'profile' ? <Profile user={user} onUser={setUser} /> : null}
        {screen === 'call' && live ? (
          <CallRoom
            user={user}
            live={live}
            peerRef={peer}
            onLeave={() => {
              peer.current?.stop()
              peer.current = null
              setLive(null)
              go('home', '/app')
              api<User>('GET', '/v1/me').then(setUser).catch(() => {})
            }}
          />
        ) : null}
        {screen === 'call' && !live ? <p>Этот звонок уже закрыт. Вернитесь в каталог.</p> : null}
      </main>
    </div>
  )
}

function Auth({ onUser }: { onUser: (u: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [role, setRole] = useState<'client' | 'operator'>('client')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      const path = mode === 'login' ? '/v1/auth/login' : '/v1/auth/register'
      const body = mode === 'login' ? { email, password } : { role, name, email, password }
      const res = await api<{ token: string; user: User }>('POST', path, body)
      setToken(res.token)
      onUser(res.user)
      history.replaceState(null, '', '/app')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cab">
      <header className="cab-bar">
        <a className="brand" href="/">
          <span className="mark" aria-hidden />
          Феникс
        </a>
      </header>
      <main className="cab-main auth">
        <section className="auth-card">
        <h1>{mode === 'login' ? 'Вход в кабинет' : 'Новый аккаунт'}</h1>
        <p className="lead">Один кабинет для клиента и для специалиста. Звонок идёт напрямую, минута списывается по секундам.</p>
        <form
          className="form"
          style={{ marginTop: 22 }}
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          {mode === 'register' ? (
            <>
              <div className="roles">
                <button type="button" className={role === 'client' ? 'on' : ''} onClick={() => setRole('client')}>
                  Клиент
                </button>
                <button type="button" className={role === 'operator' ? 'on' : ''} onClick={() => setRole('operator')}>
                  Специалист
                </button>
              </div>
              <label>
                Имя
                <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
              </label>
            </>
          ) : null}
          <label>
            Почта
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Пароль
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </label>
          {err ? <p className="err">{err}</p> : null}
          <button className="btn solid" type="submit" disabled={busy}>
            {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
          <button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Нет аккаунта — зарегистрироваться' : 'Уже есть аккаунт — войти'}
          </button>
        </form>
        </section>
      </main>
    </div>
  )
}

function Catalog({ user, onCall }: { user: User; onCall: (s: Started) => void }) {
  const [ops, setOps] = useState<User[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    api<User[]>('GET', '/v1/operators?online=true')
      .then(setOps)
      .catch((e) => setErr((e as Error).message))
  }, [])
  const call = async (id: string, kind: 'audio' | 'video') => {
    setErr('')
    try {
      onCall(await api<Started>('POST', '/v1/calls', { operatorId: id, kind }))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <>
      <div className="between">
        <div>
          <h1>Кто сейчас на линии</h1>
          <p className="lead">На балансе {rub(user.balance ?? 0)}. Звонок начнётся, если хватает хотя бы на минуту.</p>
        </div>
      </div>
      {err ? <p className="err">{err}</p> : null}
      <div className="grid cards">
        {(ops ?? []).map((op) => (
          <article className="panel" key={op.id}>
            <div className="between">
              <div className="who">
                <div className="avatar">{op.name.slice(0, 1)}</div>
                <div>
                  <b>{op.name}</b>
                  <div className="tag">{CATS[op.category || ''] || 'Специалист'}</div>
                </div>
              </div>
              <span className="price-pill">{rub(op.pricePerMinute || 0)}/мин</span>
            </div>
            {op.about ? <p className="lead">{op.about}</p> : null}
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn solid sm" disabled={op.busy} onClick={() => call(op.id, 'audio')}>
                Голос
              </button>
              <button className="tiny" disabled={op.busy} onClick={() => call(op.id, 'video')}>
                Видео
              </button>
              {op.busy ? <span className="tag">На звонке</span> : <span className="tag ok">Свободен</span>}
            </div>
          </article>
        ))}
      </div>
      {ops && ops.length === 0 ? <p className="lead">Сейчас никого нет на линии. Зайдите чуть позже.</p> : null}
    </>
  )
}

function OperatorHome({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [price, setPrice] = useState(String(Math.round((user.pricePerMinute || 6000) / 100)))
  const [err, setErr] = useState('')
  const complete = !!(user.age && user.gender && user.about)
  const toggle = async () => {
    setErr('')
    try {
      onUser(await api<User>('PUT', '/v1/me/online', { online: !user.online }))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const savePrice = async () => {
    setErr('')
    try {
      onUser(await api<User>('PUT', '/v1/me/price', { pricePerMinute: Math.round(Number(price) * 100) }))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <>
      <h1>Кабинет специалиста</h1>
      <p className="lead">
        {user.online ? 'Вы на линии и можете принимать звонки.' : 'Вы не на линии. Клиенты вас не видят.'} Доход{' '}
        {rub(user.earned || 0)}.
      </p>
      {!complete ? <p className="err">Чтобы выйти на линию, заполните возраст, пол и текст о себе в профиле.</p> : null}
      {err ? <p className="err">{err}</p> : null}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', marginTop: 18 }}>
        <section className="panel">
          <h2>Линия</h2>
          <p className="lead">{user.online ? 'Принимаете звонки' : 'Не в сети'}</p>
          <button className="btn solid sm" style={{ marginTop: 12 }} onClick={toggle} disabled={!complete && !user.online}>
            {user.online ? 'Уйти с линии' : 'Выйти на линию'}
          </button>
        </section>
        <section className="panel">
          <h2>Ставка</h2>
          <label>
            Рублей в минуту
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} />
          </label>
          <button className="btn solid sm" style={{ marginTop: 12 }} onClick={savePrice}>
            Сохранить
          </button>
        </section>
      </div>
    </>
  )
}

function Profile({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [name, setName] = useState(user.name)
  const [age, setAge] = useState(user.age ? String(user.age) : '')
  const [gender, setGender] = useState(user.gender || '')
  const [about, setAbout] = useState(user.about || '')
  const [category, setCategory] = useState(user.category || 'psychology')
  const [education, setEducation] = useState(user.education || '')
  const [years, setYears] = useState(user.experienceYears ? String(user.experienceYears) : '')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)
  const save = async () => {
    setErr('')
    setOk(false)
    try {
      const body: Record<string, unknown> = { name }
      if (about) body.about = about
      if (gender) body.gender = gender
      if (age) body.age = Number(age)
      if (user.role === 'operator') {
        body.category = category
        body.education = education
        if (years) body.experienceYears = Number(years)
      }
      onUser(await api<User>('PATCH', '/v1/me', body))
      setOk(true)
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <>
      <h1>Профиль</h1>
      <p className="lead">{user.email}</p>
      <form
        className="form"
        style={{ marginTop: 18 }}
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label>
          Имя
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </label>
        <label>
          Возраст
          <input value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" />
        </label>
        <label>
          Пол
          <select value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Не указан</option>
            <option value="female">Женский</option>
            <option value="male">Мужской</option>
            <option value="other">Другой</option>
          </select>
        </label>
        <label>
          О себе
          <textarea value={about} onChange={(e) => setAbout(e.target.value)} />
        </label>
        {user.role === 'operator' ? (
          <>
            <label>
              Направление
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {Object.entries(CATS).map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Образование
              <input value={education} onChange={(e) => setEducation(e.target.value)} />
            </label>
            <label>
              Лет практики
              <input value={years} onChange={(e) => setYears(e.target.value.replace(/\D/g, '').slice(0, 2))} />
            </label>
          </>
        ) : null}
        {err ? <p className="err">{err}</p> : null}
        {ok ? <p className="tag ok">Сохранено</p> : null}
        <button className="btn solid" type="submit">
          Сохранить
        </button>
      </form>
    </>
  )
}

function Wallet({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [list, setList] = useState<Tx[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api<Tx[]>('GET', '/v1/wallet/transactions').then(setList).catch(() => {})
  }, [])
  const topup = async () => {
    setErr('')
    try {
      const res = await api<{ balance: number }>('POST', '/v1/wallet/topup', { amount: 50000 })
      onUser({ ...user, balance: res.balance })
      setList(await api<Tx[]>('GET', '/v1/wallet/transactions'))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <>
      <h1>{user.role === 'operator' ? 'Доход' : 'Баланс'}</h1>
      <p className="lead" style={{ fontSize: 32, color: 'var(--ink)', fontWeight: 800 }}>
        {rub(user.role === 'operator' ? user.earned || 0 : user.balance || 0)}
      </p>
      {user.role !== 'operator' ? (
        <button className="btn solid sm" onClick={topup}>
          Пополнить на 500 ₽
        </button>
      ) : null}
      {err ? <p className="err">{err}</p> : null}
      <div className="grid" style={{ marginTop: 18 }}>
        {list.map((t) => (
          <div className="panel between" key={t.id}>
            <div>
              <b>{t.title}</b>
              <div className="tag">{new Date(t.createdAt).toLocaleString('ru-RU')}</div>
            </div>
            <b>
              {t.amount > 0 ? '+' : ''}
              {rub(t.amount)}
            </b>
          </div>
        ))}
        {list.length === 0 ? <p className="lead">Операций пока нет.</p> : null}
      </div>
    </>
  )
}

function CallRoom({
  user,
  live,
  peerRef,
  onLeave,
}: {
  user: User
  live: { call: Call; join: Join; offerer: boolean }
  peerRef: { current: PeerCall | null }
  onLeave: () => void
}) {
  const localRef = useRef<HTMLVideoElement>(null)
  const remoteRef = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const [muted, setMuted] = useState(false)
  const [cam, setCam] = useState(false)
  const [seconds, setSeconds] = useState(live.call.billedSeconds || 0)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const call = live.call
  const over = ['ended', 'declined', 'missed', 'canceled'].includes(call.status)
  const peerName = user.role === 'operator' ? call.clientName : call.operatorName

  useEffect(() => {
    const local = localRef.current
    const remote = remoteRef.current
    if (!local || !remote) return
    const peer = new PeerCall(call.id, live.join.iceServers, call.kind === 'video', live.offerer, local, remote)
    peerRef.current = peer
    const alreadyActive = call.status === 'active'
    peer
      .open()
      .then(() => {
        if (alreadyActive) return peer.setActive(true)
      })
      .catch((e: Error) => setErr(e.message || 'Нет доступа к микрофону'))
    return () => peer.stop()
    // The connection belongs to this call id. Later status changes must not rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.id])

  useEffect(() => {
    if (call.status !== 'active') return
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [call.status])

  useEffect(() => {
    if (!over) return
    peerRef.current?.stop()
    peerRef.current = null
    if (localRef.current) localRef.current.srcObject = null
    if (remoteRef.current) remoteRef.current.srcObject = null
  }, [over, peerRef])

  const hangup = async () => {
    try {
      await api('POST', `/v1/calls/${call.id}/end`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const sendReview = async () => {
    if (!rating) return
    try {
      await api('POST', `/v1/calls/${call.id}/review`, { rating, comment })
      onLeave()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const spent = Math.ceil((call.pricePerMinute * Math.max(seconds, call.billedSeconds)) / 60)

  return (
    <>
      <div className="call-stage">
        <video ref={remoteRef} autoPlay playsInline />
        <video ref={localRef} className={call.kind === 'video' ? 'local' : 'local off'} autoPlay playsInline muted />
        {call.kind === 'audio' && call.status === 'active' ? (
          <div className="audio-call">
            <div className="avatar">{peerName?.slice(0, 1) || 'Ф'}</div>
            <h2>{peerName || 'Собеседник'}</h2>
            <p>Аудиозвонок</p>
          </div>
        ) : null}
        {call.status !== 'active' ? (
          <div className="wait">
            <h2>{peerName || 'Собеседник'}</h2>
            <p>{call.status === 'ringing' ? (live.offerer ? 'Вызов…' : 'Подключение…') : 'Звонок завершён'}</p>
          </div>
        ) : null}
      </div>
      {err ? <p className="err">{err}</p> : null}
      <div className="meter">
        <div>
          <div className="tag">Время</div>
          <b>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </b>
        </div>
        <div>
          <div className="tag">{user.role === 'operator' ? 'Начислено' : 'Списано'}</div>
          <b>{rub(user.role === 'operator' ? call.operatorShare || spent : call.total || spent)}</b>
        </div>
        <div>
          <div className="tag">Ставка</div>
          <b>{rub(call.pricePerMinute)}/мин</b>
        </div>
      </div>
      {!over ? (
        <div className="row" style={{ marginTop: 14 }}>
          <button
            className="tiny"
            onClick={() => {
              const next = !muted
              setMuted(next)
              peerRef.current?.mute(next)
            }}
          >
            {muted ? 'Включить микрофон' : 'Выключить микрофон'}
          </button>
          {call.kind === 'video' ? (
            <button
              className="tiny"
              onClick={() => {
                const next = !cam
                setCam(next)
                peerRef.current?.camera(next)
              }}
            >
              {cam ? 'Включить камеру' : 'Выключить камеру'}
            </button>
          ) : null}
          <button className="btn solid sm" onClick={hangup}>
            Завершить
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 16 }}>
          {user.role === 'client' && call.status === 'ended' && !call.reviewed ? (
            <div className="panel">
              <h2>Как прошёл разговор?</h2>
              <div className="stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className={n <= rating ? 'on' : ''} type="button" onClick={() => setRating(n)}>
                    ★
                  </button>
                ))}
              </div>
              <label>
                Отзыв
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
              <button className="btn solid sm" style={{ marginTop: 10 }} onClick={sendReview}>
                Отправить
              </button>
            </div>
          ) : (
            <button className="btn solid sm" onClick={onLeave}>
              Готово
            </button>
          )}
        </div>
      )}
    </>
  )
}

function decline(id: string) {
  return api('POST', `/v1/calls/${id}/decline`)
}
function accept(id: string) {
  return api<Started>('POST', `/v1/calls/${id}/accept`)
}
