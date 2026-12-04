import { useEffect, useState } from 'react'
import { api, money } from '../lib/api'
import { dateKey, formatDate } from '../lib/dates'
import PublicReviews from '../components/PublicReviews'

export default function BookingPage({ settings, setToast }) {
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [slots, setSlots] = useState([])
  const [availabilityMessage, setAvailabilityMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const service = settings?.services?.find((item) => item.id === serviceId)
  const [today] = useState(() => dateKey(new Date()))

  useEffect(() => {
    if (!serviceId || !date) return undefined

    const controller = new AbortController()
    api(
      `/api/public/availability?date=${encodeURIComponent(date)}&service=${encodeURIComponent(serviceId)}`,
      { signal: controller.signal },
    )
      .then((result) => {
        setSlots(result.slots)
        setAvailabilityMessage(result.slots.length ? '' : 'No hay horarios disponibles')
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setAvailabilityMessage('No se pudieron cargar los horarios')
      })

    return () => controller.abort()
  }, [date, serviceId])

  async function submitBooking(event) {
    event.preventDefault()
    const form = event.currentTarget
    setSubmitting(true)
    const payload = Object.fromEntries(new FormData(form).entries())
    try {
      const result = await api('/api/public/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      setToast({ message: result.message || 'Turno solicitado. ¡Gracias!', kind: 'success' })
      form.reset()
      setServiceId('')
      setDate('')
      setTime('')
      setSlots([])
    } catch (error) {
      setToast({ message: error.message, kind: 'error' })
      if (error.status === 409) setTime('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="page customer-page">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> BARBERÍA · ESTILO · DETALLE</p>
          <h1>Tu próximo<br /><em>gran corte.</em></h1>
          <p className="hero-description">{settings?.publicNote || 'Reserva tu horario y te esperamos.'}</p>
          <div className="hero-meta">
            <span className="meta-icon">✦</span>
            <span>
              Atención personalizada<br />
              <small>{settings?.address || 'Reserva tu turno en línea'}</small>
            </span>
          </div>
        </div>

        <div className="booking-card">
          <div className="card-heading">
            <div><p className="eyebrow">AGENDA ONLINE</p><h2>Reserva tu turno</h2></div>
            <span className="step-badge">01 <i>/ 03</i></span>
          </div>
          <form onSubmit={submitBooking}>
            <label className="field-label" htmlFor="service">Servicio
              <select id="service" name="service" required value={serviceId} onChange={(event) => {
                const value = event.target.value
                setServiceId(value)
                setTime('')
                setSlots([])
                setAvailabilityMessage(value && date ? 'Buscando horarios...' : '')
              }}>
                <option value="">Selecciona un servicio</option>
                {(settings?.services || []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {money(item.price, settings?.currency)}</option>
                ))}
              </select>
            </label>
            <div className="form-row">
              <label className="field-label" htmlFor="booking-date">Fecha
                <input id="booking-date" name="date" type="date" min={today} required value={date} onChange={(event) => {
                  setDate(event.target.value)
                  setTime('')
                  setSlots([])
                  setAvailabilityMessage(serviceId && event.target.value ? 'Buscando horarios...' : '')
                }} />
              </label>
              <label className="field-label" htmlFor="booking-time">Horario
                <select id="booking-time" name="time" required disabled={!slots.length} value={time} onChange={(event) => setTime(event.target.value)}>
                  <option value="">{availabilityMessage || 'Elige una fecha primero'}</option>
                  {slots.map((slot) => <option key={slot} value={slot}>{slot} hs</option>)}
                </select>
              </label>
            </div>
            <label className="field-label" htmlFor="customer-name">Tu nombre
              <input id="customer-name" name="name" type="text" placeholder="¿Cómo te llamas?" autoComplete="name" minLength="2" maxLength="80" required />
            </label>
            <label className="field-label" htmlFor="customer-phone">Teléfono / WhatsApp
              <input id="customer-phone" name="phone" type="tel" placeholder="Ej. +54 9 11 1234 5678" autoComplete="tel" minLength="6" maxLength="30" required />
            </label>
            <p className="phone-footnote">Incluye el código de país para poder enviar encuestas por WhatsApp.</p>
            <label className="field-label" htmlFor="customer-notes">Nota <span className="optional">(opcional)</span>
              <textarea id="customer-notes" name="notes" rows="2" maxLength="300" placeholder="¿Algo que debamos saber?" />
            </label>
            {service && date && time && (
              <p className="booking-summary">
                {service.name} · {formatDate(date)} a las {time} hs · {money(service.price, settings?.currency)}
              </p>
            )}
            <button className="button button-primary button-wide" disabled={submitting} type="submit">
              {submitting ? 'Enviando solicitud...' : <>Encontrar un horario <span>↗</span></>}
            </button>
            <p className="form-footnote">Tu turno quedará pendiente de confirmación.</p>
          </form>
        </div>
      </section>

      <section className="service-section">
        <div className="section-intro">
          <p className="eyebrow"><span className="eyebrow-line" /> ELIGE TU EXPERIENCIA</p>
          <h2>Servicios <em>a tu medida.</em></h2>
        </div>
        <div className="service-list">
          {(settings?.services || []).map((item, index) => (
            <article className="service-item" key={item.id}>
              <span className="service-number">{String(index + 1).padStart(2, '0')}</span>
              <div><h3>{item.name}</h3><p>{item.duration} minutos</p></div>
              <strong>{money(item.price, settings?.currency)}</strong>
            </article>
          ))}
          {!settings && <p className="muted">Cargando servicios...</p>}
        </div>
      </section>
      <PublicReviews />
    </main>
  )
}
