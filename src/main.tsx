import '@fontsource-variable/alexandria/wght.css'
import '@fontsource-variable/readex-pro/wght.css'
import './styles.css'
import { MotionConfig } from 'motion/react'
import { createRoot } from 'react-dom/client'
import { App } from './app.tsx'
import { I18nProvider } from './lib/i18n.tsx'
import { ToastProvider } from './ui.tsx'

async function start() {
  if (__DEMO__) await (await import('./demo/backend.ts')).startDemo()
  createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><I18nProvider><ToastProvider><App /></ToastProvider></I18nProvider></MotionConfig>)
}
void start()
