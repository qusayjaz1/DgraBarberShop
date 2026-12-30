import { ImagePlus } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from './ui.tsx'

export const PhotoPick = ({ label, onFile, busy }: { label: string; onFile: (f: File) => void; busy?: boolean }) => <label className={`btn btn-line filepick ${busy ? 'busy' : ''}`}>{busy ? <span className="spin" /> : <ImagePlus size={18} />}{label}<input type="file" accept="image/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>

/** A small picture that opens large. */
export function Pic({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false)
  return <><button type="button" className="pic" aria-label={label} onClick={() => setOpen(true)}><img src={src} alt="" /></button>{open && <Sheet title={label} onClose={() => setOpen(false)}><img src={src} alt={label} className="pic-large" /></Sheet>}</>
}
