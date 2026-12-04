import { NavLink, useLocation } from 'react-router-dom'

export default function Header({ shopName, token, logout }) {
  const location = useLocation()
  const onOwnerPage = location.pathname.startsWith('/owner')

  return (
    <header className="topbar">
      <NavLink className="brand" to="/" aria-label="KRATOS BARBER, inicio">
        <img className="brand-logo" src="/KRATOSBARBER.PNG.jpeg" alt="Logo Kratos Barber" />
        <span>
          <strong>{(shopName || 'KRATOS BARBER').toUpperCase()}</strong>
          <small>TURNOS ONLINE</small>
        </span>
      </NavLink>
      <nav className="top-actions" aria-label="Navegación principal">
        <NavLink className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} end to="/">
          Reservar turno
        </NavLink>
        <NavLink className={() => `nav-link${onOwnerPage ? ' active' : ''}`} to="/owner/calendar">
          Acceso dueño
        </NavLink>
        {token && onOwnerPage && (
          <button className="nav-link" onClick={logout} type="button">Cerrar sesión</button>
        )}
      </nav>
    </header>
  )
}
