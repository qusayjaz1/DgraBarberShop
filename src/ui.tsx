import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronsRight, Globe, X, type LucideIcon } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import type { FadeHeight } from '../shared/types.ts'
import { langOf, langs } from '../shared/lang.ts'
import { along, follow, reveal, slid, tick, useTabDrag } from './lib/drag.ts'
import { useI18n } from './lib/i18n.tsx'
import { go, href, type At, type Page } from './lib/router.ts'
import { bigHead, goodsPicture, headPicture } from './pictures.ts'

export const ease = [.2, .7, .2, 1] as const

export function Link({ to, at, children, className, onGo, ...rest }: { to: Page; at?: At; children: ReactNode; className?: string; onGo?: () => void; 'aria-current'?: 'page' | undefined; 'aria-label'?: string }) {
  return <a {...rest} href={href(to, at)} className={className} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onGo?.(); go(to, {}, at) }}>{children}</a>
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'line' | 'quiet' | 'danger' | 'light'; busy?: boolean; small?: boolean }
export const Button = ({ kind = 'main', busy, small, className = '', children, disabled, ...rest }: ButtonProps) => (
  <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`btn btn-${kind}${small ? ' btn-small' : ''} ${className}`}>{busy && <span className="spin" aria-hidden="true" />}{children}</button>
)

export function Field({ label, hint, error, children, ...rest }: { label: string; hint?: string; error?: string; children?: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId(), note = error || hint, props = { id, 'aria-describedby': note ? id + 'n' : undefined, 'aria-invalid': error ? true : undefined }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(props) : <input {...props} {...rest} />}
      {note && <small id={id + 'n'} className={error ? 'bad' : ''}>{note}</small>}
    </div>
  )
}
export const Select = ({ label, value, onChange, options, hint }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; hint?: string }) => (
  <Field label={label} hint={hint}>{p => <select {...p} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</Field>
)
export const Area = ({ label, value, onChange, hint, rows = 3, max = 500, auto }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number; max?: number; auto?: boolean }) => (
  <Field label={label} hint={hint}>{p => <textarea {...p} rows={rows} maxLength={max} value={value} dir={auto ? 'auto' : undefined} onChange={e => onChange(e.target.value)} />}</Field>
)
export const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="toggle"><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><span className="track" aria-hidden="true" /><span>{label}</span></label>
)
export function Segments<T extends string>({ value, onChange, options, label }: { value: T | ''; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const id = useId(), box = useRef<HTMLDivElement>(null), at = options.findIndex(o => o.value === value), drag = useTabDrag(box, 'button', n => onChange(options[n].value), at), shown = options[drag.over ?? at]?.value
  // Chosen by a swipe, a tab can still be out of sight.
  useEffect(() => { const el = box.current?.children[at]; if (el) reveal(box.current!, el) }, [at])
  return (
    <div className="segments" role="group" aria-label={label} ref={box} onPointerDown={drag.onPointerDown} onDragStart={drag.onDragStart}>
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} className={o.value === shown ? 'under' : ''} onClick={() => onChange(o.value)}>
          {o.value === shown && <motion.span layoutId={id} className="thumb" transition={{ duration: .28, ease }} />}<span>{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** The bar of tabs at the bottom of a phone. Tap one, or slide a finger along the bar and let go. */
export interface Tab { key: string; label: string; icon: LucideIcon; on: boolean; to?: Page; onTap?: () => void; badge?: number }
export function TabBar({ tabs, label }: { tabs: Tab[]; label: string }) {
  const box = useRef<HTMLElement>(null), drag = useTabDrag(box, 'a, button', n => box.current?.querySelectorAll<HTMLElement>('a, button')[n]?.click())
  return (
    <motion.nav layoutRoot className="tabbar" aria-label={label} ref={box} style={{ '--n': tabs.length } as object} onPointerDown={drag.onPointerDown} onDragStart={drag.onDragStart as never}>
      {tabs.map((x, n) => {
        const lit = drag.over === null ? x.on : drag.over === n, current = x.on ? 'page' as const : undefined
        const inside = <>{lit && <motion.span layoutId="tab" className="tab-thumb" transition={{ duration: .24, ease }} />}<x.icon size={20} aria-hidden="true" /><span>{x.label}</span>{!!x.badge && <em className="num">{x.badge}</em>}</>
        return x.to ? <Link key={x.key} to={x.to} aria-current={current} className={lit ? 'under' : ''}>{inside}</Link> : <button key={x.key} type="button" aria-current={current} className={lit ? 'under' : ''} onClick={x.onTap}>{inside}</button>
      })}
    </motion.nav>
  )
}

/** Takes a payment by dragging the knob to the end, so a stray touch never does. Two taps, or Enter twice, do the same for anyone who cannot drag. */
export function SlidePay({ amount, onPay, busy, disabled }: { amount: string; onPay: () => Promise<boolean>; busy?: boolean; disabled?: boolean }) {
  const { t, rtl } = useI18n(), ref = useRef<HTMLButtonElement>(null), [armed, setArmed] = useState(0), [state, setState] = useState<'' | 'busy' | 'paid'>(''), dragged = useRef(false), stop = useRef<() => void>(undefined), later = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => { stop.current?.(); clearTimeout(later.current) }, [])
  useEffect(() => setArmed(0), [amount, disabled])
  const track = () => ref.current!.clientWidth - 64
  const put = (at: number, live?: boolean) => { const s = ref.current?.style; if (!s) return; s.setProperty('--at', at + 'px'); s.setProperty('--part', String(at / Math.max(1, track()))); ref.current!.classList.toggle('held', !!live) }
  const pay = async () => {
    clearTimeout(later.current); setArmed(0)
    if (ref.current!.form?.reportValidity() === false) return put(0)
    put(track()); setState('busy')
    const ok = await onPay()
    if (!ref.current) return
    if (!ok) { setState(''); put(0); return }
    tick(24); setState('paid'); later.current = setTimeout(() => { setState(''); put(0) }, 900)
  }
  return (
    <button ref={ref} type="button" className="slide-pay" disabled={disabled || busy || state !== ''} aria-busy={state === 'busy' || undefined} onBlur={() => setArmed(0)}
      onPointerDown={e => {
        if (e.button !== 0) return
        const far = track(); let at = 0, end = false
        dragged.current = false; stop.current?.()
        stop.current = follow(e, {
          move: x => { const dx = x.clientX - e.clientX; if (!dragged.current && Math.abs(dx) < 6) return; dragged.current = true; at = along(dx, far, rtl); put(at, true); if (slid(at, far) !== end) { end = !end; if (end) tick() } },
          end: x => { if (!dragged.current) return; setTimeout(() => { dragged.current = false }, 60); if (x && slid(at, far)) void pay(); else put(0) },
        })
      }}
      onClick={() => {
        if (dragged.current) return
        // A double tap by mistake is not two decisions.
        if (armed) { if (Date.now() - armed > 350) void pay(); return }
        setArmed(Date.now()); clearTimeout(later.current); later.current = setTimeout(() => setArmed(0), 5000)
      }}>
      <span className="slide-fill" aria-hidden="true" /><span className="slide-say num" aria-live="polite">{t(armed ? 'tapAgainPay' : 'slidePay', { n: amount })}</span>
      <span className="slide-knob" aria-hidden="true">{state === 'busy' ? <span className="spin" /> : state === 'paid' ? <Check size={26} /> : <ChevronsRight size={26} className="flip" />}</span>
    </button>
  )
}

/** A native dialog, so focus, Escape and screen readers behave; it slides up on phones and fades in on desktops. */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useI18n(), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  /** On a phone the sheet goes away the way it came: pulled down by its top. */
  const pull = (e: React.PointerEvent) => {
    const d = ref.current!
    if (e.pointerType === 'mouse' || innerWidth > 640 || (e.target as Element).closest('button')) return
    let y = 0
    const put = (calm: string) => { d.style.transition = calm; d.style.translate = y ? `0 ${y}px` : '' }
    follow(e, {
      move: x => { y = Math.max(0, x.clientY - e.clientY); put('none') },
      end: x => { const gone = x && (y > 120 || (y > 40 && y / Math.max(1, x.timeStamp - e.timeStamp) > .6)); if (gone) { onClose(); requestAnimationFrame(() => { y = 0; if (d.isConnected) put('') }) } else { y = 0; put('translate .28s cubic-bezier(.2, .7, .2, 1)') } },
    })
  }
  return (
    <dialog ref={ref} className={wide ? 'sheet wide' : 'sheet'} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }} onMouseDown={e => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-body">
        <header onPointerDown={pull}><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label={t('close')} onClick={onClose}><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  )
}
export function Confirm({ title, text, extra, yes, no, onYes, onNo, onClose }: { title: string; text: string; extra?: ReactNode; yes: string; no: string; onYes: () => Promise<unknown> | void; /** When the other button does something too, rather than just closing. */ onNo?: () => Promise<unknown> | void; onClose: () => void }) {
  const run = useRun()
  return <Sheet title={title} onClose={onClose}><p className="muted">{text}</p>{extra}<div className="row end"><Button kind="line" busy={onNo && run.busy} onClick={() => onNo ? run(async () => { await onNo(); onClose() }) : onClose()}>{no}</Button><Button kind="danger" busy={run.busy} onClick={() => run(async () => { await onYes(); onClose() })}>{yes}</Button></div></Sheet>
}

const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {})
export const useToast = () => useContext(ToastContext)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<{ id: number; text: string; bad?: boolean }[]>([]), n = useRef(0), layer = useRef<HTMLDivElement>(null)
  const push = useCallback((text: string, bad?: boolean) => {
    const id = ++n.current
    setList(l => [...l.slice(-2), { id, text, bad }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), bad ? 6000 : 3500)
    // Re-opening puts the layer above any dialog that opened since.
    const el = layer.current; if (el?.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover() }
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div ref={layer} className="toasts" popover="manual" role="status" aria-live="polite">
        <AnimatePresence>{list.map(x => <motion.div key={x.id} layout className={x.bad ? 'toast bad' : 'toast'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .22, ease }}>{!x.bad && <Check size={16} />}{x.text}</motion.div>)}</AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

/** Runs an action once at a time and shows its error. */
export function useRun() {
  const [busy, setBusy] = useState(false), toast = useToast(), { error } = useI18n()
  /** Says whether it worked, so a form can stay open when it did not. */
  const run = async (fn: () => Promise<unknown>) => { if (busy) return false; setBusy(true); try { await fn(); return true } catch (e) { toast(error(e), true); return false } finally { setBusy(false) } }
  return Object.assign(run, { busy })
}

/** A barber pole the size of a word. It turns while the shop is open, as the real one does. */
export const MiniPole = ({ on }: { on: boolean }) => <span className={on ? 'mini-pole on' : 'mini-pole'} aria-hidden="true"><i /></span>

const tints = ['brass', 'teal', 'wine', 'green']
/** A person as a small tile from the wall: their photo, or their initial on one of its colours. */
export function Face({ name, photo, size = 44 }: { name: string; photo?: string; size?: number }) {
  return photo ? <img className="face" src={photo} alt="" width={size} height={size} loading="lazy" /> : <span className={`face tint-${tints[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4]}`} style={{ width: size, height: size, fontSize: size * .44 }} aria-hidden="true">{[...name][0]}</span>
}

/** One picture from the haircut wall: the shop's photo, or one of ours. `big` is for the stage, where it is drawn twice as fine. */
export function CutPic({ cut, fade = '', big }: { cut: { art: string; photo?: string }; fade?: FadeHeight | ''; big?: boolean }) {
  if (cut.photo) return <img className="cut-photo" src={cut.photo} alt="" loading="lazy" />
  const src = headPicture(cut.art, fade), fine = big && !fade && bigHead(cut.art)
  return <img className="head" src={src} srcSet={fine ? `${src} 440w, ${fine} 800w` : undefined} sizes={fine ? '(max-width: 960px) 80vw, 480px' : undefined} width={440} height={510} alt="" loading={big ? 'eager' : 'lazy'} draggable={false} />
}
export const ProductPic = ({ photo, n }: { photo?: string; n: number }) => <img className={photo ? 'cut-photo' : 'good-shot'} src={photo || goodsPicture(n)} alt="" loading="lazy" />

/** English first, then Arabic and Hebrew, each written in its own script. */
export function LangPicker() {
  const { lang, setLang, t } = useI18n()
  return <label className="lang"><Globe size={18} aria-hidden="true" /><select aria-label={t('language')} value={lang} onChange={e => setLang(langOf(e.target.value))}>{langs.map(l => <option key={l.id} value={l.id} lang={l.id}>{l.label}</option>)}</select></label>
}
export const Rolling = ({ value }: { value: number }) => (
  <span className="rolling"><AnimatePresence mode="popLayout" initial={false}><motion.span key={value} initial={{ y: '60%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-60%', opacity: 0 }} transition={{ duration: .35, ease }}>{value}</motion.span></AnimatePresence></span>
)
