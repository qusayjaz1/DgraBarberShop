import { useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n.tsx'
import { setToken } from '../lib/api.ts'
import { go, shopKey, usePage } from '../lib/router.ts'
import { Segments } from '../ui.tsx'
import { demoAdmin, demoSignIn } from './backend.ts'
import { signedIn } from '../staff/session.ts'

type Role = 'customer' | 'b1' | 'owner' | 'admin'
export default function DemoBar() {
  const { t } = useI18n(), page = usePage(), [who, setWho] = useState<Role>('owner')
  const role: Role = page === 'admin' ? 'admin' : page.startsWith('staff') ? who : 'customer'
  const pick = async (r: Role) => {
    if (r === 'customer') { go('shops'); return }
    if (r === 'admin') { await demoAdmin(); go('admin'); return }
    setToken('', ''); await demoSignIn(r); setWho(r); signedIn(); go('staff', {}, { shop: 'main' })
  }
  useEffect(() => { if (page === 'admin') void demoAdmin(); else if (page.startsWith('staff') && !shopKey()) void demoSignIn('owner').then(signedIn) }, []) // a reload starts a fresh demo
  return <div className="demo-bar"><span>{t('demoNote')}</span><Segments label={t('demoNote')} value={role} onChange={r => void pick(r)} options={[{ value: 'customer', label: t('customer') }, { value: 'b1', label: t('barber') }, { value: 'owner', label: t('owner') }, { value: 'admin', label: t('admin') }]} /></div>
}
