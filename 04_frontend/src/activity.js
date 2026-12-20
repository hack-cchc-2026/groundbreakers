// Avisos visuales de lo que hace el sistema (descargas y subidas a la nube, verificación final). Es un canal de la
// interfaz: no guarda nada ni reemplaza a las notificaciones.
const target = typeof window !== 'undefined' ? window : null
export function announce(event) {
  target?.dispatchEvent(new CustomEvent('gz:activity', {detail: {id: crypto.randomUUID(), at: Date.now(), ...event}}))
}
export function onActivity(listener) {
  if (!target) return () => {}
  const handler = e => listener(e.detail)
  target.addEventListener('gz:activity', handler)
  return () => target.removeEventListener('gz:activity', handler)
}
