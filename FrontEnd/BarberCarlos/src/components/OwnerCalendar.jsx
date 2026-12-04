import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { dateKey, formatDate } from '../lib/dates'

const statusLabels = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
  completed: 'Completado',
  no_show: 'No asistió',
}

export default function OwnerCalendar({ token, setToken, setToast }) {
  const [appointments, setAppointments] = useState([])
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [today] = useState(() => dateKey(new Date()))

  useEffect(() => {
    const from = dateKey(new Date(month.getFullYear(), month.getMonth(), 1))
    const to = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0))
    const controller = new AbortController()
    api(`/api/admin/appointments?from=${from}&to=${to}`, { signal: controller.signal }, token)
      .then((result) => {
        if (!Array.isArray(result)) {
          throw new Error('La API de turnos devolvió un formato inválido. Revisa la URL del backend.')
        }
        setAppointments(result)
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
  }, [month, setToast, setToken, token])

  async function updateStatus(id, status) {
    try {
      const result = await api(`/api/admin/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }, token)
      setAppointments((current) => current.map((item) => item.id === id ? { ...item, status, reviewToken: result.reviewToken || item.reviewToken } : item))
      setToast({ message: 'Estado del turno actualizado.', kind: 'success' })
    } catch (error) {
      if (error.status === 401) {
        sessionStorage.removeItem('barberOwnerToken')
        setToken('')
      }
      setToast({ message: error.message, kind: 'error' })
    }
  }

  const year = month.getFullYear()
  const monthNumber = month.getMonth()
  const firstDay = new Date(year, monthNumber, 1)
  const gridStart = new Date(year, monthNumber, 1 - firstDay.getDay())
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart)
    day.setDate(gridStart.getDate() + index)
    return day
  })
  const dayAppointments = appointments.filter((item) => item.date === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time))

  return (
    <section className="calendar-layout">
      <div className="calendar-card">
        <div className="calendar-toolbar">
          <div>
            <p className="eyebrow">AGENDA DE TURNOS</p>
            <h2>{month.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</h2>
          </div>
          <div className="calendar-arrows">
            <button className="icon-button" aria-label="Mes anterior" onClick={() => {
              const value = new Date(year, monthNumber - 1, 1)
              setMonth(value)
              setSelectedDate(dateKey(value))
            }} type="button">‹</button>
            <button className="icon-button" onClick={() => {
              const value = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
              setMonth(value)
              setSelectedDate(today)
            }} type="button">Hoy</button>
            <button className="icon-button" aria-label="Mes siguiente" onClick={() => {
              const value = new Date(year, monthNumber + 1, 1)
              setMonth(value)
              setSelectedDate(dateKey(value))
            }} type="button">›</button>
          </div>
        </div>
        <div className="calendar-grid calendar-weekdays" aria-hidden="true">
          {['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="calendar-grid">
          {days.map((day) => {
            const key = dateKey(day)
            const hasAppointments = appointments.some((item) => item.date === key && item.status !== 'cancelled')
            const classes = [
              'calendar-day',
              day.getMonth() !== monthNumber ? 'outside' : '',
              key === today ? 'today' : '',
              key === selectedDate ? 'selected' : '',
            ].filter(Boolean).join(' ')
            return (
              <button className={classes} key={key} onClick={() => {
                setSelectedDate(key)
                if (day.getMonth() !== monthNumber) setMonth(new Date(day.getFullYear(), day.getMonth(), 1))
              }} type="button" aria-label={`${formatDate(key)}${hasAppointments ? ', con turnos' : ''}`}>
                <span>{day.getDate()}</span>{hasAppointments && <i className="calendar-dot" />}
              </button>
            )
          })}
        </div>
        <div className="calendar-legend">
          <span><i className="legend-dot" /> Con turnos</span>
          <span><i className="legend-dot legend-today" /> Hoy</span>
        </div>
      </div>
      <aside className="agenda-card">
        <div className="agenda-heading">
          <p className="eyebrow">DETALLE DEL DÍA</p>
          <h2>{formatDate(selectedDate)}</h2>
          <p className="muted">{dayAppointments.length} {dayAppointments.length === 1 ? 'turno agendado' : 'turnos agendados'}</p>
        </div>
        <div className="appointment-list">
          {!dayAppointments.length && <div className="empty-state"><span>✦</span><p>No hay turnos para este día.</p></div>}
          {dayAppointments.map((item) => (
            <article className="appointment-item" key={item.id}>
              <div className="appointment-time"><strong>{item.time || '—'}</strong><span>{item.duration || 30} min</span></div>
              <div className="appointment-info">
                <h3>{item.name || 'Cliente'}</h3>
                <p>{item.service || 'Servicio'}</p>
                <a href={`tel:${item.phone}`}>{item.phone || 'Sin teléfono'}</a>
                {item.notes && <p className="appointment-note">“{item.notes}”</p>}
                {item.status === 'completed' && item.reviewToken && item.phone && (
                  <a
                    className="whatsapp-review-link"
                    href={`https://wa.me/${item.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${item.name || ''}, gracias por visitarnos. ¿Nos dejas tu reseña? ${window.location.origin}/review/${item.reviewToken}`)}`}
                    rel="noreferrer"
                    target="_blank"
                  >Enviar encuesta por WhatsApp ↗</a>
                )}
              </div>
              <div className="appointment-actions">
                <span className={`status-badge status-${item.status}`}>{statusLabels[item.status] || 'Pendiente'}</span>
                <select aria-label="Cambiar estado de turno" className="status-select" value={item.status} onChange={(event) => updateStatus(item.id, event.target.value)}>
                  {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
            </article>
          ))}
        </div>
      </aside>
    </section>
  )
}
