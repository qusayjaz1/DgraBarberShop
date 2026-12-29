import { ImagePlus } from 'lucide-react'
import { api } from '../lib/api.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { Area, Field } from '../ui.tsx'

/** Shrinks a phone photo in the browser before it is sent. */
export async function readPhoto(file: File, max: number): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('image') }), k = Math.min(1, max / Math.max(bitmap.width, bitmap.height)), c = document.createElement('canvas')
  c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height)
  return (await api<{ url: string }>('POST', 'staff/images', { data: c.toDataURL('image/jpeg', .82) })).url
}
export const PhotoPick = ({ label, onFile, busy }: { label: string; onFile: (f: File) => void; busy?: boolean }) => <label className={`btn btn-line filepick ${busy ? 'busy' : ''}`}>{busy ? <span className="spin" /> : <ImagePlus size={18} />}{label}<input type="file" accept="image/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>

export type Texts = Record<string, string>
const suffixes: { suffix: string; word: Word; dir: 'ltr' | 'rtl' }[] = [{ suffix: '', word: 'english', dir: 'ltr' }, { suffix: 'Ar', word: 'arabic', dir: 'rtl' }, { suffix: 'He', word: 'hebrew', dir: 'rtl' }]
export const textsOf = (x: object | null, ...keys: string[]): Texts => Object.fromEntries(keys.flatMap(k => suffixes.map(l => [k + l.suffix, String((x as Record<string, unknown> | null)?.[k + l.suffix] ?? '')])))
/** One text the customers read, in all three languages. Only the English is needed. */
export function In3({ label, k, value, onChange, required, max, long }: { long?: boolean; label: string; k: string; value: Texts; onChange: (v: Texts) => void; required?: boolean; max?: number }) {
  const { t } = useI18n()
  return <div className="in3">{suffixes.map(l => long ? <Area key={l.suffix} label={`${label} (${t(l.word)})`} rows={3} max={max} auto value={value[k + l.suffix] ?? ''} onChange={v => onChange({ ...value, [k + l.suffix]: v })} /> : <Field key={l.suffix} label={`${label} (${t(l.word)})`} dir={l.dir} maxLength={max} required={required && !l.suffix} value={value[k + l.suffix] ?? ''} onChange={e => onChange({ ...value, [k + l.suffix]: e.target.value })} />)}</div>
}

