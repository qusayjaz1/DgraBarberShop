import { useState } from 'react'
import type { QueuePlace } from '../../shared/types.ts'
import { BellRow, useBell } from '../bell.tsx'
import { api } from '../lib/api.ts'
import { remembered, usePoll, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { useRange } from './parts.tsx'
import { Button, Field, Rolling, Select, useRun } from '../ui.tsx'

export function Queue() {
  const [code, setCode] = useState(remembered.get('queue')), keep = (v: string) => { remembered.set('queue', v); setCode(v) }
  return code ? <Place code={code} onGone={() => keep('')} /> : <Join onJoined={keep} />
}

function Join({ onJoined }: { onJoined: (code: string) => void }) {
  const i = useI18n(), { t } = i, { config: c, refresh } = useShop(), run = useRun(), range = useRange(), q = c.queue
  const [name, setName] = useState(remembered.get('name')), [phone, setPhone] = useState(remembered.get('phone')), [service, setService] = useState(c.services[0]?.id ?? ''), [barberId, setBarber] = useState('any')
  if (!q.open) return <div className="wrap narrow page"><h1>{t('queue')}</h1><p className="lead">{t('lineClosed')}</p><div className="row"><Button onClick={() => go('book')}>{t('bookChair')}</Button></div></div>
  return (
    <div className="wrap queue-join page">
      <div><h1>{t('queueLead')}</h1><div className="big-figures"><p><strong><Rolling value={q.waiting} /></strong>{t('lineWaiting')}</p><p><strong><Rolling value={q.minutes} /></strong>{t('lineMinutes')}</p></div></div>
      <form className="panel stack" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api<QueuePlace>('POST', 'queue', { name, phone, serviceIds: [service], barberId, lang: i.lang }); remembered.set('name', name); remembered.set('phone', phone); onJoined(r.code); void refresh() }) }}>
        <Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" dir="auto" maxLength={60} />
        <Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" dir="ltr" />
        <Select label={t('tabServices')} value={service} onChange={setService} options={c.services.map(s => ({ value: s.id, label: `${i.of(s)} (${range(s, barberId === 'any' ? c.barbers : c.barbers.filter(b => b.id === barberId)).price})` }))} />
        <Select label={t('barber')} value={barberId} onChange={setBarber} options={[{ value: 'any', label: t('anyone') }, ...c.barbers.map(b => ({ value: b.id, label: i.of(b) }))]} />
        <Button type="submit" busy={run.busy} disabled={!name.trim() || !phone.trim()}>{t('joinQueue')}</Button>
      </form>
    </div>
  )
}

function Place({ code, onGone }: { code: string; onGone: () => void }) {
  const { t } = useI18n(), run = useRun(), bell = useBell('customer', { queue: code }), { data: p, error } = usePoll(() => api<QueuePlace>('GET', 'queue/' + code), 10_000, [code])
  if (error?.message === 'notFound') { queueMicrotask(onGone); return null }
  if (!p) return <div className="wrap narrow page"><p className="empty">{t('loading')}</p></div>
  const waiting = p.status === 'waiting', over = p.status === 'served' || p.status === 'left'
  return (
    <div className={`place ${p.status === 'called' ? 'called' : ''}`}><div className="wrap" aria-live="polite">
      {waiting && p.ahead > 0 ? <><strong className="place-number"><Rolling value={p.ahead} /></strong><h1>{t('yourPlace')}</h1></> : <h1 className="place-word">{t(waiting ? 'youNext' : p.status === 'called' ? 'calledYou' : p.status === 'served' ? 'seated' : 'leftQueue')}</h1>}
      {waiting && <p className="lead">{t('about', { n: p.minutes })}</p>}{!over && <p>{t('keepOpen')}</p>}
      {/* Someone in line has no time to move an app to their Home Screen. */}
      {waiting && bell.state !== 'home' && <BellRow bell={bell} why="bellQueue" />}
      <div className="row">{over ? <Button onClick={onGone}>{t('rejoin')}</Button> : <Button busy={run.busy} onClick={() => run(async () => { await api('POST', `queue/${code}/leave`); onGone() })}>{t('leave')}</Button>}</div>
    </div></div>
  )
}
