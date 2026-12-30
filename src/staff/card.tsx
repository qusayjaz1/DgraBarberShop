import { Download, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { drawCard, openPicture } from '../lib/card.ts'
import { useI18n } from '../lib/i18n.tsx'
import { urlFrom } from '../lib/links.ts'
import { PhotoPick } from '../photo.tsx'
import { Button, Segments, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { qrPath } from './qr.tsx'
import { useStaff } from './state.tsx'

/** A picture to post: the cut before and after, the shop's name, and a code that opens the booking page. */
export function CardSheet({ saved, onClose }: { /** The finished cut, when it was saved already. */ saved?: string; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), toast = useToast(), run = useRun()
  const [before, setBefore] = useState<File | null>(null), [after, setAfter] = useState<File | string | null>(saved ?? null), [shape, setShape] = useState<'post' | 'story'>('post'), [yes, setYes] = useState(false), [made, setMade] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!after) return
    let live = true, url = ''
    void (async () => {
      const [b, a] = await Promise.all([before && openPicture(before), openPicture(after)]), shop = i.text(s.settings, 'shopName')
      const blob = await drawCard({ before: b, after: a, story: shape === 'story', rtl: i.rtl, qr: qrPath(urlFrom(s.settings.bookingUrl, 'card')), text: { before: t('cardBefore'), after: t('cardAfter'), shop, line: s.settings.instagram ? `\u2066@${s.settings.instagram}\u2069` : i.text(s.settings, 'area'), scan: t('cardScan') } })
      if (!live) return
      url = URL.createObjectURL(blob); setMade({ url, file: new File([blob], 'cut.jpg', { type: 'image/jpeg' }) })
    })().catch(e => { if (live) toast(i.error(e), true) })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [before, after, shape, i.lang])
  const can = !!made && !!navigator.canShare?.({ files: [made.file] })
  const share = () => run(async () => { try { await navigator.share({ files: [made!.file] }) } catch (e) { if ((e as Error).name !== 'AbortError') throw new Error('share') } })
  return (
    <Sheet title={t('picCard')} onClose={onClose}><p className="muted">{t('picCardText')}</p>
      <div className="row"><PhotoPick label={t(before ? 'cardBeforeChange' : 'cardBeforePick')} onFile={setBefore} /><PhotoPick label={t(after ? 'cardAfterChange' : 'cardAfterPick')} onFile={setAfter} /></div>
      {made && <><Segments label={t('cardShape')} value={shape} onChange={setShape} options={[{ value: 'post', label: t('cardPost') }, { value: 'story', label: t('cardStory') }]} />
        <img className="card-shot" src={made.url} alt={t('picCard')} />
        <Toggle label={t('cardYes')} on={yes} onChange={setYes} />
        <div className="row end">{can && <Button busy={run.busy} disabled={!yes} onClick={() => void share()}><Share2 size={18} />{t('cardShare')}</Button>}<Button kind={can ? 'line' : 'main'} disabled={!yes} onClick={() => { const a = document.createElement('a'); a.href = made.url; a.download = made.file.name; a.click() }}><Download size={18} />{t('cardSave')}</Button></div></>}
    </Sheet>
  )
}
