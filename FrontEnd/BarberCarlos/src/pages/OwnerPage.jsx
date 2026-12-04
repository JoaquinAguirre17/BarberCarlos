import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import OwnerCalendar from '../components/OwnerCalendar'
import OwnerLogin from '../components/OwnerLogin'
import OwnerSettings from '../components/OwnerSettings'

export default function OwnerPage({ token, setToken, setToast }) {
  const location = useLocation()
  const navigate = useNavigate()
  const isSettings = location.pathname.endsWith('/settings')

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
            <div className="dashboard-tabs" role="tablist">
              <button className={`tab-button${!isSettings ? ' active' : ''}`} onClick={() => navigate('/owner/calendar')} type="button">Calendario</button>
              <button className={`tab-button${isSettings ? ' active' : ''}`} onClick={() => navigate('/owner/settings')} type="button">Configuración</button>
            </div>
          </div>
          {isSettings
            ? <OwnerSettings key="settings" token={token} setToken={setToken} setToast={setToast} />
            : <OwnerCalendar key="calendar" token={token} setToken={setToken} setToast={setToast} />}
        </div>
      )}
    </main>
  )
}
