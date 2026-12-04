const apiBaseUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')

export async function api(url, options = {}, token = '') {
  if (import.meta.env.PROD && !apiBaseUrl) {
    throw new Error('Configura VITE_API_URL con la URL pública del backend en Render.')
  }
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${apiBaseUrl}${url}`, { ...options, headers })
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    const error = new Error('La API no devolvió JSON. Revisa VITE_API_URL y vuelve a desplegar el frontend.')
    error.status = response.status
    throw error
  }
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('La API devolvió una respuesta JSON inválida.')
  }
  if (!response.ok) {
    const error = new Error(data.error || 'No se pudo completar la solicitud.')
    error.status = response.status
    throw error
  }
  return data
}

export function money(value, currency = 'ARS') {
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(Number(value) || 0)
  } catch {
    return `${currency} ${Number(value) || 0}`
  }
}
