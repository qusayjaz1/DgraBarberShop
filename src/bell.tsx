import { Bell as Icon, BellRing, Share } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n, type Word } from './lib/i18n.tsx'
import { blocked, canPush, pushOn, tell, turnOff, turnOn, wantsHome, type As, type Proof } from './lib/push.ts'
import { Button, useRun } from './ui.tsx'

export type BellState = 'none' | 'off' | 'on' | 'blocked' | 'home'
/** Whether this phone takes notifications here. While they are on, every new thing on the page is added by itself. */
export function useBell(as: As, proof: Proof) {
  const { lang } = useI18n(), run = useRun(), key = JSON.stringify(proof)
  const [state, setState] = useState<BellState>(() => wantsHome() ? 'home' : !canPush() ? 'none' : blocked() ? 'blocked' : pushOn(as) && Notification.permission === 'granted' ? 'on' : 'off')
  useEffect(() => { if (state === 'on') void tell(as, proof, lang).catch(() => {}) }, [as, key, lang])
  return {
    state, busy: run.busy,
    on: () => run(async () => { setState(await turnOn(as, proof, lang) ? 'on' : blocked() ? 'blocked' : 'off') }),
    off: () => run(async () => { await turnOff(as); setState('off') }),
  }
}

/** The offer to be told, and how it stands. `why` says what about. `code` is what an iPhone needs again once the app is on its Home Screen. */
export function BellRow({ bell, why, code, onLater }: { bell: ReturnType<typeof useBell>; why: Word; code?: string; onLater?: () => void }) {
  const { t } = useI18n(), [how, setHow] = useState(false), { state } = bell
  if (state === 'none') return null
  return (
    <section className={`bell is-${state}`} aria-label={t('notifications')}>
      {state === 'on' ? <BellRing size={22} aria-hidden="true" /> : <Icon size={22} aria-hidden="true" />}
      <div className="grow" aria-live="polite"><b>{t(state === 'on' ? 'bellOn' : state === 'blocked' ? 'bellBlocked' : 'bellAsk')}</b><p className="muted">{t(state === 'blocked' ? 'bellBlockedHow' : why)}</p>
        {how && <ol className="bell-how"><li>{t('home1')} <Share size={16} aria-hidden="true" /></li><li>{t('home2')}</li><li>{code ? <>{t('home3code')} <bdi dir="ltr" className="num"><b>{code}</b></bdi></> : t('home3')}</li></ol>}</div>
      {state === 'off' && <span className="row"><Button small busy={bell.busy} onClick={() => void bell.on()}>{t('turnOn')}</Button>{onLater && <Button small kind="quiet" onClick={onLater}>{t('notNow')}</Button>}</span>}
      {state === 'on' && <Button small kind="quiet" busy={bell.busy} onClick={() => void bell.off()}>{t('turnOff')}</Button>}
      {state === 'home' && !how && <span className="row"><Button small kind="line" onClick={() => setHow(true)}>{t('showHow')}</Button>{onLater && <Button small kind="quiet" onClick={onLater}>{t('notNow')}</Button>}</span>}
    </section>
  )
}
export function Bell({ why, code, ...proof }: Proof & { why: Word; code?: string }) { return <BellRow bell={useBell('customer', proof)} why={why} code={code} /> }
