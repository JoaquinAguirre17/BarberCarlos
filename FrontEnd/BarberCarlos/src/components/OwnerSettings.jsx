import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { formatDate } from '../lib/dates'

const dayLabels = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export default function OwnerSettings({ token, setToken, setToast }) {
  const [settings, setSettings] = useState(null)
  const [closedDateInput, setClosedDateInput] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api('/api/admin/settings', { signal: controller.signal }, token)
      .then((result) => {
        if (!Array.isArray(result.schedule) || !Array.isArray(result.services) || !Array.isArray(result.closedDates)) {
          throw new Error('La configuración de la API está incompleta o tiene un formato inválido.')
        }
        setSettings(result)
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        if (error.status === 401) {
          sessionStorage.removeItem('barberOwnerToken')
          setToken('')
        }
        setToast({ message: error.message, kind: 'error' })
      })
    return () => controller.abort()
  }, [setToast, setToken, token])

  function update(key, value) {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  function updateSchedule(day, key, value) {
    setSettings((current) => ({
      ...current,
      schedule: current.schedule.map((item) => item.day === day ? { ...item, [key]: value } : item),
    }))
  }

  function updateService(index, key, value) {
    setSettings((current) => ({
      ...current,
      services: current.services.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item),
    }))
  }

  function addService() {
    if (settings.services.length >= 20) {
      setToast({ message: 'Puedes configurar hasta 20 servicios.', kind: 'error' })
      return
    }
    update('services', [...settings.services, { id: '', name: '', duration: 30, price: 0 }])
  }

  function addClosedDate() {
    if (!closedDateInput) {
      setToast({ message: 'Selecciona una fecha para cerrar.', kind: 'error' })
      return
    }
    if (settings.closedDates.includes(closedDateInput)) {
      setToast({ message: 'Esa fecha ya está cerrada.', kind: 'error' })
      return
    }
    update('closedDates', [...settings.closedDates, closedDateInput].sort())
    setClosedDateInput('')
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    const usedIds = new Set()
    const services = settings.services.map((service) => {
      let id = service.id
      if (!id) {
        id = service.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)
      }
      if (!id) id = `servicio-${Math.random().toString(36).slice(2, 8)}`
      const base = id
      let suffix = 2
      while (usedIds.has(id)) id = `${base.slice(0, 36)}-${suffix++}`
      usedIds.add(id)
      return { ...service, id, duration: Number(service.duration), price: Number(service.price) }
    })

    try {
      const result = await api('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, services }),
      }, token)
      setSettings(result.settings)
      setToast({ message: result.message, kind: 'success' })
    } catch (error) {
      if (error.status === 401) {
        sessionStorage.removeItem('barberOwnerToken')
        setToken('')
      }
      setToast({ message: error.message, kind: 'error' })
    } finally {
      setSaving(false)
    }
  }

  if (!settings) return <p className="muted">Cargando configuración...</p>

  return (
    <section className="settings-view">
      <form onSubmit={save}>
        <div className="settings-card">
          <div className="settings-heading">
            <div><p className="eyebrow">IDENTIDAD DEL LOCAL</p><h2>Datos del negocio</h2></div>
          </div>
          <div className="settings-fields">
            <label className="field-label">Nombre del local<input maxLength="80" required value={settings.shopName} onChange={(event) => update('shopName', event.target.value)} /></label>
            <label className="field-label">Dirección<input maxLength="120" value={settings.address || ''} onChange={(event) => update('address', event.target.value)} placeholder="Calle, ciudad" /></label>
            <label className="field-label">Teléfono<input maxLength="30" value={settings.phone || ''} onChange={(event) => update('phone', event.target.value)} placeholder="Teléfono de contacto" /></label>
            <label className="field-label">Moneda
              <select value={settings.currency} onChange={(event) => update('currency', event.target.value)}>
                {['ARS', 'USD', 'CLP', 'MXN', 'UYU'].map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
            </label>
            <label className="field-label">Intervalo entre turnos
              <select value={settings.slotMinutes} onChange={(event) => update('slotMinutes', Number(event.target.value))}>
                {[15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutos</option>)}
              </select>
            </label>
            <label className="field-label">Mensaje para clientes<input maxLength="240" value={settings.publicNote || ''} onChange={(event) => update('publicNote', event.target.value)} /></label>
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-heading">
            <div><p className="eyebrow">HORARIO SEMANAL</p><h2>Días y horarios</h2></div>
            <p className="muted">Define cuándo pueden reservar tus clientes.</p>
          </div>
          <div className="schedule-list">
            {settings.schedule.map((day) => (
              <div className={`schedule-row${day.enabled ? '' : ' disabled-day'}`} key={day.day}>
                <label className="day-toggle">
                  <input type="checkbox" checked={day.enabled} onChange={(event) => updateSchedule(day.day, 'enabled', event.target.checked)} />
                  <span className="toggle-track" /><strong>{dayLabels[day.day]}</strong>
                </label>
                <div className="schedule-times">
                  <input aria-label={`Apertura ${dayLabels[day.day]}`} disabled={!day.enabled} type="time" value={day.start} onChange={(event) => updateSchedule(day.day, 'start', event.target.value)} />
                  <span>a</span>
                  <input aria-label={`Cierre ${dayLabels[day.day]}`} disabled={!day.enabled} type="time" value={day.end} onChange={(event) => updateSchedule(day.day, 'end', event.target.value)} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-heading service-settings-heading">
            <div><p className="eyebrow">TU MENÚ</p><h2>Servicios y precios</h2></div>
            <button className="button button-secondary" onClick={addService} type="button">＋ Agregar servicio</button>
          </div>
          <div className="admin-services">
            {settings.services.map((service, index) => (
              <div className="admin-service-row" key={`${service.id}-${index}`}>
                <span className="service-number">{String(index + 1).padStart(2, '0')}</span>
                <label className="field-label">Nombre<input maxLength="60" required value={service.name} onChange={(event) => updateService(index, 'name', event.target.value)} /></label>
                <label className="field-label">Duración
                  <select value={service.duration} onChange={(event) => updateService(index, 'duration', Number(event.target.value))}>
                    {[15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240].map((duration) => <option key={duration} value={duration}>{duration} min</option>)}
                  </select>
                </label>
                <label className="field-label">Precio<input min="0" step="100" type="number" required value={service.price} onChange={(event) => updateService(index, 'price', Number(event.target.value))} /></label>
                <button className="remove-service" aria-label={`Eliminar ${service.name}`} disabled={settings.services.length <= 1} onClick={() => update('services', settings.services.filter((_, itemIndex) => itemIndex !== index))} type="button">×</button>
              </div>
            ))}
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-heading">
            <div><p className="eyebrow">EXCEPCIONES</p><h2>Días cerrados</h2></div>
            <p className="muted">Cierra fechas puntuales sin cambiar el horario semanal.</p>
          </div>
          <div className="closed-date-form">
            <label className="field-label" htmlFor="closed-date">Agregar fecha<input id="closed-date" type="date" value={closedDateInput} onChange={(event) => setClosedDateInput(event.target.value)} /></label>
            <button className="button button-secondary" onClick={addClosedDate} type="button">Agregar cierre</button>
          </div>
          <div className="closed-dates-list">
            {settings.closedDates.length
              ? [...settings.closedDates].sort().map((date) => (
                <span className="closed-date-chip" key={date}>
                  {formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })}
                  <button aria-label={`Quitar cierre ${date}`} onClick={() => update('closedDates', settings.closedDates.filter((item) => item !== date))} type="button">×</button>
                </span>
              ))
              : <span className="muted">Todavía no hay días cerrados.</span>}
          </div>
        </div>

        <div className="settings-save-row">
          <p className="muted">Los cambios se aplicarán a las próximas reservas.</p>
          <button className="button button-primary" disabled={saving} type="submit">
            {saving ? 'Guardando...' : <>Guardar configuración <span>↗</span></>}
          </button>
        </div>
      </form>
    </section>
  )
}
