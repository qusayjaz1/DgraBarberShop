import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '../lib/i18n.tsx'
import { Area, Button, Field, useRun, useToast } from '../ui.tsx'
import { useStaff, whatsappLink } from './state.tsx'

export function Messages() {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), toast = useToast(), [date, setDate] = useState(s.today), [text, setText] = useState(s.settings[i.lang === 'ar' ? 'templatesAr' : i.lang === 'he' ? 'templatesHe' : 'templates'].broadcast), [max, setMax] = useState(30)
  const people = new Set(s.bookings.filter(b => b.date === date && b.status === 'booked' && b.customerId).map(b => b.customerId)).size
  return (
    <>
      <header className="desk-head"><h1>{t('messages')}</h1></header>
      {!s.smsOn && <p className="notice">{t('smsOff')}</p>}
      <div className="today-cols">
        <section><h2>{t('log')}</h2>{s.messages.length ? <ul className="rows">{s.messages.slice(0, max).map(m => <li key={m.id} className="msg"><div className="msg-top"><b><bdi>{m.name}</bdi></b><small className="muted">{t(`k_${m.kind}`)}</small><span className={`status status-${m.status === 'sent' ? 'booked' : 'noshow'}`}>{t(m.by ? 'm_push' : `m_${m.status}`)}</span></div><p><bdi>{m.text}</bdi></p>{m.status !== 'sent' && <a className="btn btn-line btn-small" href={whatsappLink(m.to, m.text)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a>}</li>)}</ul> : <p className="empty">{t('noMessages')}</p>}{s.messages.length > max && <Button kind="line" onClick={() => setMax(max + 50)}>{t('more')}</Button>}</section>
        <div className="stack">
          <form className="panel stack" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await act('POST', 'owner/broadcast', { date, text }); toast(t(r.sent ? 'sentN' : 'preparedN', { n: r.count })) }) }}>
            <h2>{t('writeAll')}</h2><Field label={t('date')} type="date" value={date} onChange={e => setDate(e.target.value)} required /><Area label={t('message')} hint={t('fields')} rows={4} value={text} onChange={setText} auto />
            <Button type="submit" busy={run.busy} disabled={!people || !text.trim()}>{t('sendTo', { n: people })}</Button></form>
          {s.waitlist.length > 0 && <section className="panel"><h2>{t('waitlist')}</h2><ul className="rows flat">{s.waitlist.map(w => <li key={w.id} className="msg-top"><b><bdi>{w.name}</bdi></b><small className="muted grow">{i.date(w.date, { weekday: 'short', day: 'numeric', month: 'short' })}</small>{w.status === 'notified' && <span className="status">{t('waitlistTold')}</span>}<a href={'tel:' + w.phone.replace(/[^\d+]/g, '')}><bdi dir="ltr">{w.phone}</bdi></a></li>)}</ul></section>}
        </div>
      </div>
    </>
  )
}
