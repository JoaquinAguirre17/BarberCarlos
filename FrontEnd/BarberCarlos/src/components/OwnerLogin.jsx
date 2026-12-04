import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'

export default function OwnerLogin({ onLogin, setToast }) {
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      const result = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      sessionStorage.setItem('barberOwnerToken', result.token)
      onLogin(result.token)
      navigate('/owner/calendar')
      setToast({ message: 'Sesión iniciada.', kind: 'success' })
    } catch (error) {
      setToast({ message: error.message, kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-panel">
      <p className="eyebrow"><span className="eyebrow-line" /> ÁREA PRIVADA</p>
      <h1>Hola, <em>Carlos.</em></h1>
      <p className="muted">Inicia sesión para administrar tus turnos y horarios.</p>
      <form onSubmit={submit}>
        <label className="field-label" htmlFor="owner-email">Correo electrónico
          <input id="owner-email" name="email" type="email" autoComplete="username" required />
        </label>
        <label className="field-label" htmlFor="owner-password">Contraseña
          <input id="owner-password" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="button button-primary button-wide" disabled={busy} type="submit">
          {busy ? 'Ingresando...' : <>Ingresar <span>↗</span></>}
        </button>
      </form>
    </div>
  )
}
