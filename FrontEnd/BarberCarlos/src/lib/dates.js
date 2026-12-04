export function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function formatDate(value, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('es-AR', options)
}
