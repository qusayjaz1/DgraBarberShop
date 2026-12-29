import { useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n.tsx'
import { setToken } from '../lib/api.ts'
import { go, usePage } from '../lib/router.ts'
import { Segments } from '../ui.tsx'
import { demoSignIn } from './backend.ts'
import { signedIn } from '../staff/session.ts'

type Role = 'customer' | 'b1' | 'owner'
export default function DemoBar() {
  const { t } = useI18n(), page = usePage(), [who, setWho] = useState<Role>('owner')
  const role: Role = page.startsWith('staff') ? who : 'customer'
  const pick = async (r: Role) => {
    if (r === 'customer') { go('home'); return }
    setToken(''); await demoSignIn(r); setWho(r); signedIn(); go('staff')
  }
  useEffect(() => { if (page.startsWith('staff')) void demoSignIn('owner').then(signedIn) }, []) // a reload starts a fresh demo
  return <div className="demo-bar"><span>{t('demoNote')}</span><Segments label={t('demoNote')} value={role} onChange={r => void pick(r)} options={[{ value: 'customer', label: t('customer') }, { value: 'b1', label: t('barber') }, { value: 'owner', label: t('owner') }]} /></div>
}
