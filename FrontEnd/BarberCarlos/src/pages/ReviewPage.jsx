import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../lib/api'

export default function ReviewPage({ setToast }) {
  const { token } = useParams()
  const [rating, setRating] = useState(5)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  async function submitReview(event) {
    event.preventDefault()
    setSubmitting(true)
    const comment = new FormData(event.currentTarget).get('comment')
    try {
      const result = await api(`/api/public/reviews/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      })
      setSubmitted(true)
      setToast({ message: result.message, kind: 'success' })
    } catch (error) {
      setToast({ message: error.message, kind: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="page review-page">
      <section className="settings-card review-form-card">
        <p className="eyebrow">TU OPINIÓN</p>
        <h1>¿Cómo estuvo <em>tu experiencia?</em></h1>
        {submitted ? <p className="muted">¡Gracias por compartir tu opinión! La revisaremos antes de publicarla.</p> : (
          <form onSubmit={submitReview}>
            <fieldset className="rating-picker">
              <legend className="field-label">Calificación</legend>
              <div role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    aria-checked={rating === value}
                    aria-label={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                    className={value <= rating ? 'selected' : ''}
                    key={value}
                    onClick={() => setRating(value)}
                    role="radio"
                    type="button"
                  >★</button>
                ))}
              </div>
            </fieldset>
            <label className="field-label" htmlFor="review-comment">Comentario
              <textarea id="review-comment" name="comment" rows="5" minLength="3" maxLength="500" required placeholder="Cuéntanos cómo te fue..." />
            </label>
            <button className="button button-primary button-wide" disabled={submitting} type="submit">
              {submitting ? 'Enviando...' : 'Enviar reseña'}
            </button>
            <p className="form-footnote">La reseña se publicará cuando el equipo la apruebe.</p>
          </form>
        )}
      </section>
    </main>
  )
}
