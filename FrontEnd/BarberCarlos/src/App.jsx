import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import BookingPage from './pages/BookingPage'
import OwnerPage from './pages/OwnerPage'
import ReviewPage from './pages/ReviewPage'
import Header from './components/Header'
import Toast from './components/Toast'
import useToast from './hooks/useToast'
import { api } from './lib/api'

export default function App() {
  const [settings, setSettings] = useState(null)
  const [token, setToken] = useState(() => sessionStorage.getItem('barberOwnerToken') || '')
  const [toast, setToast] = useToast()

  useEffect(() => {
    api('/api/public/settings')
      .then((result) => {
        if (!Array.isArray(result.services)) {
          throw new Error('La respuesta de configuración de la API no tiene el formato esperado.')
        }
        setSettings(result)
      })
      .catch((error) => setToast({ message: error.message, kind: 'error' }))
  }, [setToast])

  useEffect(() => {
    if (settings?.shopName) document.title = `${settings.shopName} | Turnos`
  }, [settings?.shopName])

  function logout() {
    sessionStorage.removeItem('barberOwnerToken')
    setToken('')
    setToast({ message: 'Sesión cerrada.', kind: 'success' })
  }

  return (
    <BrowserRouter>
      <Header shopName={settings?.shopName} token={token} logout={logout} />
      <Routes>
        <Route path="/" element={<BookingPage settings={settings} setToast={setToast} />} />
        <Route path="/review/:token" element={<ReviewPage setToast={setToast} />} />
        <Route path="/owner/*" element={<OwnerPage token={token} setToken={setToken} setToast={setToast} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toast toast={toast} />
      <footer className="footer">
        <span>{(settings?.shopName || 'BARBER CARLOS').toUpperCase()}</span>
        <span>HECHO CON ATENCIÓN AL DETALLE</span>
      </footer>
    </BrowserRouter>
  )
}
