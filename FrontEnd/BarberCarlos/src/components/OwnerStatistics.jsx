import { useEffect, useState } from 'react'
import { api, money } from '../lib/api'

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export default function OwnerStatistics({ token, setToken, setToast }) {
  const [month, setMonth] = useState(currentMonth)
  const [stats, setStats] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api(`/api/admin/statistics?month=${encodeURIComponent(month)}`, { signal: controller.signal }, token)
      .then(setStats)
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

  return (
    <section className="statistics-view">
      <div className="settings-card">
        <div className="settings-heading">
          <div><p className="eyebrow">RENDIMIENTO</p><h2>Estadísticas del mes</h2></div>
          <label className="field-label month-picker" htmlFor="stats-month">Mes
            <input id="stats-month" type="month" value={month} onChange={(event) => {
              setMonth(event.target.value)
              setStats(null)
            }} />
          </label>
        </div>
        {!stats ? <p className="muted">Cargando estadísticas...</p> : (
          <>
            <div className="stats-grid">
              <article className="stat-card"><span>Turnos</span><strong>{stats.total}</strong><small>{stats.completed} completados</small></article>
              <article className="stat-card"><span>Ingresos realizados</span><strong>{money(stats.revenue)}</strong><small>Solo turnos completados</small></article>
              <article className="stat-card"><span>Por confirmar</span><strong>{stats.pending}</strong><small>{stats.confirmed} confirmados</small></article>
              <article className="stat-card"><span>Calificación media</span><strong>{stats.averageRating ? `${stats.averageRating} / 5` : '—'}</strong><small>{stats.reviews} reseñas recibidas</small></article>
            </div>
            <div className="stats-detail">
              <h3>Turnos por servicio</h3>
              {!Object.keys(stats.services).length
                ? <p className="muted">Todavía no hay turnos este mes.</p>
                : Object.entries(stats.services).sort((a, b) => b[1] - a[1]).map(([service, count]) => (
                  <div className="service-stat" key={service}><span>{service}</span><strong>{count}</strong></div>
                ))}
              <p className="stats-footnote">{stats.cancelled} cancelados · {stats.noShow} ausencias</p>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
