import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import OwnerCalendar from '../components/OwnerCalendar'
import OwnerLogin from '../components/OwnerLogin'
import OwnerSettings from '../components/OwnerSettings'
import OwnerStatistics from '../components/OwnerStatistics'
import OwnerReviews from '../components/OwnerReviews'

export default function OwnerPage({ token, setToken, setToast }) {
  const location = useLocation()
  const navigate = useNavigate()
  const section = location.pathname.split('/')[2] || 'calendar'

  useEffect(() => {
    if (location.pathname === '/owner') navigate('/owner/calendar', { replace: true })
  }, [location.pathname, navigate])

  return (
    <main className="page owner-page">
      {!token ? (
        <OwnerLogin onLogin={setToken} setToast={setToast} />
      ) : (
        <div className="dashboard">
          <div className="dashboard-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow-line" /> ADMINISTRACIÓN</p>
              <h1>Tu agenda, <em>bajo control.</em></h1>
            </div>
            <div className="dashboard-tabs">
              <button className={`tab-button${section === 'statistics' ? ' active' : ''}`} onClick={() => navigate('/owner/statistics')} type="button">Estadísticas</button>
              <button className={`tab-button${section === 'calendar' ? ' active' : ''}`} onClick={() => navigate('/owner/calendar')} type="button">Calendario</button>
              <button className={`tab-button${section === 'reviews' ? ' active' : ''}`} onClick={() => navigate('/owner/reviews')} type="button">Reseñas</button>
              <button className={`tab-button${section === 'settings' ? ' active' : ''}`} onClick={() => navigate('/owner/settings')} type="button">Configuración</button>
            </div>
          </div>
          {section === 'settings'
            ? <OwnerSettings key="settings" token={token} setToken={setToken} setToast={setToast} />
            : section === 'statistics'
              ? <OwnerStatistics key="statistics" token={token} setToken={setToken} setToast={setToast} />
              : section === 'reviews'
                ? <OwnerReviews key="reviews" token={token} setToken={setToken} setToast={setToast} />
                : <OwnerCalendar key="calendar" token={token} setToken={setToken} setToast={setToast} />}
        </div>
      )}
    </main>
  )
}
