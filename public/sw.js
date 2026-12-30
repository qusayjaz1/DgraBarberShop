// Shows notifications, and nothing else: pages are never kept here, so nobody is left on an old version.
addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil(clients.claim()))
addEventListener('push', e => {
  let n = {}
  try { n = e.data.json() } catch { /* a phone shows something for every push, so it gets the name */ }
  e.waitUntil(registration.showNotification(n.title || 'Fadeline', { body: n.body || '', icon: '/icon-192.png', badge: '/badge-96.png', tag: n.tag || 'fadeline', renotify: true, lang: n.lang || 'en', dir: n.lang === 'ar' || n.lang === 'he' ? 'rtl' : 'ltr', data: { url: n.url || '/' } }))
})
addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', location.origin)
  if (url.origin !== location.origin) return
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]
    if (!open) return clients.openWindow(url.href)
    await open.focus().catch(() => {})
    return open.navigate(url.href).catch(() => clients.openWindow(url.href))
  })())
})
