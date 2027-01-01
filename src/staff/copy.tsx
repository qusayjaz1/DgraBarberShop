import { Download } from 'lucide-react'
import type { CopyMonth, ShopCopy } from '../../shared/types.ts'
import { hhmm, realDay } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { workbook, writeBack } from '../lib/sheet.ts'
import type { Copy } from '../../shared/restore.ts'
import { Button, useRun, useToast } from '../ui.tsx'
import { BringBack } from './back.tsx'
import { useStaff } from './state.tsx'

/** Every list the shop has, the months that were put away included. */
async function readAll(): Promise<Copy> {
  const { months, ...c } = await api<ShopCopy>('GET', 'owner/copy'), old: CopyMonth[] = []
  for (const m of months) old.push(await api<CopyMonth>('GET', 'owner/copy/' + m))
  // A month can be put away while the file is made, and then it is in both answers.
  const all = <T extends { id: string; date: string }>(l: T[]) => [...new Map(l.map(x => [x.id, x])).values()].sort((a, b) => a.date.localeCompare(b.date))
  return { ...c, bookings: all([...old.flatMap(x => x.bookings), ...c.bookings]), sales: all([...old.flatMap(x => x.sales), ...c.sales]) }
}

/** Everything the shop wrote down, as one spreadsheet put together on this device. */
export function CopyData() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), toast = useToast()
  const make = async () => {
    const c = await readAll(), who = (id: string) => i.of(s.barbers.find(b => b.id === id)), rtl = i.rtl
    const bytes = workbook([
      { name: t('clients'), rtl, head: [t('name'), t('phone'), t('visits'), t('noShows'), t('spent'), t('cStamps'), t('cFirst'), t('cLast'), t('cNote'), t('cBlocked')], rows: c.customers.map(x => [x.name, x.phone, x.visits, x.noShows, x.spent, x.stamps, x.firstAt.slice(0, 10), x.lastAt.slice(0, 10), x.note, x.blocked ? t('cYes') : '']) },
      { name: t('cBookings'), rtl, head: [t('date'), t('time'), t('cUntil'), t('name'), t('phone'), t('cService'), t('barber'), t('price'), t('cPaid'), t('tip'), t('cMethod'), t('deposit'), t('cStatus'), t('cNote')], rows: c.bookings.map(b => [realDay(b.date, b.start).date, hhmm(b.start), hhmm(b.end), b.name, b.phone, i.names(b.items), who(b.barberId), b.price, b.payment?.amount ?? '', b.payment?.tip || '', b.payment ? t(b.payment.method) : '', b.deposit?.amount ?? '', t(`st_${b.status}`), b.note]) },
      { name: t('cSales'), rtl, head: [t('date'), t('cWhat'), t('amount'), t('cMethod'), t('barber')], rows: c.sales.map(x => [x.date, x.items.map(p => `${i.of(p)} × ${p.qty}`).join(', '), x.amount, t(x.method), who(x.barberId)]) },
      { name: t('giftCards'), rtl, head: [t('date'), t('code'), t('name'), t('cWhat'), t('amount'), t('cLeft'), t('cMethod')], rows: c.giftCards.map(g => [g.date, g.code, g.name, g.pass ? i.of(g.pass) : t('giftCard'), g.amount, g.balance, t(g.method)]) },
      { name: t('expenses'), rtl, head: [t('date'), t('cWhat'), t('amount'), t('tillSpent')], rows: c.expenses.map(e => [e.date, e.label, e.amount, e.cash ? t('cYes') : '']) },
      { name: t('tillDays'), rtl, head: [t('date'), t('tillOpening'), t('tillCash'), t('tillTips'), t('tillSpent'), t('tillOut'), t('tillExpected'), t('tillCounted'), t('cDiff'), t('tillLeft'), t('card'), t('transfer'), t('cNote')], rows: c.closings.map(x => [x.date, x.opening, x.cash, x.tipsIn ? x.tips : 0, x.spent, x.out, x.expected, x.counted, x.counted - x.expected, x.left, x.card, x.transfer, x.note]) },
      await writeBack({ v: 1, shop: s.settings.shopName, made: s.today, countryCode: s.settings.countryCode, data: c }),
    ])
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    a.href = url; a.download = `${s.settings.shopName.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'shop'} ${s.today}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
    toast(t('copyDone'))
  }
  return <section className="stack settings" aria-label={t('copyTitle')}><h2>{t('copyTitle')}</h2><p>{t('copyText')}</p><p className="muted">{t('copyPrivate')}</p><div><Button kind="line" busy={run.busy} onClick={() => void run(make)}><Download size={18} />{t('copyMake')}</Button></div><BringBack readAll={readAll} /></section>
}
