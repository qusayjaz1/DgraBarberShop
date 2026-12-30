import { api } from '../lib/api.ts'
import { shrink } from '../lib/photo.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { Area, Field } from '../ui.tsx'

/** Shrinks a phone photo in the browser before it is sent. */
export const readPhoto = async (file: File, max: number) => (await api<{ url: string }>('POST', 'staff/images', { data: await shrink(file, max) })).url
export { PhotoPick } from '../photo.tsx'

export type Texts = Record<string, string>
const suffixes: { suffix: string; word: Word; dir: 'ltr' | 'rtl' }[] = [{ suffix: '', word: 'english', dir: 'ltr' }, { suffix: 'Ar', word: 'arabic', dir: 'rtl' }, { suffix: 'He', word: 'hebrew', dir: 'rtl' }]
export const textsOf = (x: object | null, ...keys: string[]): Texts => Object.fromEntries(keys.flatMap(k => suffixes.map(l => [k + l.suffix, String((x as Record<string, unknown> | null)?.[k + l.suffix] ?? '')])))
/** One text the customers read, in all three languages. Only the English is needed. */
export function In3({ label, k, value, onChange, required, max, long }: { long?: boolean; label: string; k: string; value: Texts; onChange: (v: Texts) => void; required?: boolean; max?: number }) {
  const { t } = useI18n()
  return <div className="in3">{suffixes.map(l => long ? <Area key={l.suffix} label={`${label} (${t(l.word)})`} rows={3} max={max} auto value={value[k + l.suffix] ?? ''} onChange={v => onChange({ ...value, [k + l.suffix]: v })} /> : <Field key={l.suffix} label={`${label} (${t(l.word)})`} dir={l.dir} maxLength={max} required={required && !l.suffix} value={value[k + l.suffix] ?? ''} onChange={e => onChange({ ...value, [k + l.suffix]: e.target.value })} />)}</div>
}

