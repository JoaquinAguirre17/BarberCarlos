import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { formatDate } from '../lib/dates'

export default function PublicReviews() {
  const [reviews, setReviews] = useState([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api('/api/public/reviews', { signal: controller.signal })
      .then(setReviews)
      .catch((error) => {
        if (error.name !== 'AbortError') console.error('No se pudieron cargar las reseñas:', error)
      })
      .finally(() => setLoaded(true))
    return () => controller.abort()
  }, [])

  return (
    <section className="public-reviews">
      <div className="section-intro">
        <p className="eyebrow"><span className="eyebrow-line" /> OPINIONES REALES</p>
        <h2>Lo que dicen <em>nuestros clientes.</em></h2>
      </div>
      {!reviews.length ? <p className="muted">{loaded ? 'Pronto compartiremos opiniones de nuestros clientes.' : 'Cargando reseñas...'}</p> : (
        <div className="public-review-list">
          {reviews.map((review, index) => (
            <article className="public-review-card" key={`${review.date}-${review.name}-${index}`}>
              <span className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
              <p className="review-comment">{review.comment}</p>
              <div><strong>{review.name}</strong><small>{review.service} · {formatDate(review.date)}</small></div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
