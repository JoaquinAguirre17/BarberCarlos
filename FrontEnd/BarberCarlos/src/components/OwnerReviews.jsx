import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { formatDate } from '../lib/dates'

export default function OwnerReviews({ token, setToken, setToast }) {
  const [reviews, setReviews] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api('/api/admin/reviews', { signal: controller.signal }, token)
      .then(setReviews)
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

  async function moderate(id, approved) {
    try {
      await api(`/api/admin/reviews/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ approved }),
      }, token)
      setReviews((current) => current.filter((review) => review.id !== id))
      setToast({ message: approved ? 'Reseña publicada.' : 'Reseña descartada.', kind: 'success' })
    } catch (error) {
      if (error.status === 401) {
        sessionStorage.removeItem('barberOwnerToken')
        setToken('')
      }
      setToast({ message: error.message, kind: 'error' })
    }
  }

  return (
    <section className="reviews-admin">
      <div className="settings-card">
        <div className="settings-heading"><div><p className="eyebrow">MODERACIÓN</p><h2>Reseñas pendientes</h2></div></div>
        {reviews === null ? <p className="muted">Cargando reseñas...</p> : !reviews.length
          ? <div className="empty-state"><span>✦</span><p>No hay reseñas pendientes de aprobación.</p></div>
          : <div className="review-list">
            {reviews.map((review) => (
              <article className="review-card" key={review.id}>
                <div className="review-card-heading"><strong>{review.name}</strong><span className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span></div>
                <p className="muted">{review.service} · {formatDate(review.date)}</p>
                <p className="review-comment">{review.comment}</p>
                <button className="button button-primary" onClick={() => moderate(review.id, true)} type="button">Aprobar reseña</button>
                <button className="text-button" onClick={() => moderate(review.id, false)} type="button">Descartar</button>
              </article>
            ))}
          </div>}
      </div>
    </section>
  )
}
