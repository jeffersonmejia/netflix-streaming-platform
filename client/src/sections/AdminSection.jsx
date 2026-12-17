import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, Database, RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/api';
import { TableSkeleton } from '../components/Skeletons';

const ADMIN_TABS = [
  { id: 'movies', label: 'CRUD Películas' },
  { id: 'tv-shows', label: 'CRUD Series' },
  { id: 'seasons', label: 'CRUD Temporadas' },
  { id: 'acid', label: 'Transacción ACID (Serie + Temp. 1)' },
];

export function AdminSection({ user, onDataMutated }) {
  const [subTab, setSubTab] = useState('movies');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const [movieForm, setMovieForm] = useState({
    title: '',
    original_title: '',
    release_date: '2026-01-15',
    runtime: '112',
    locale: 'es',
    available_globally: true,
  });

  const [showForm, setShowForm] = useState({
    title: '',
    original_title: '',
    release_date: '2026-02-01',
    locale: 'es',
    available_globally: true,
  });

  const [seasonForm, setSeasonForm] = useState({
    title: '',
    season_number: '1',
    tv_show_id: '',
    release_date: '2026-02-01',
    runtime: '420',
  });

  const [acidForm, setAcidForm] = useState({
    showTitle: '',
    showLocale: 'es',
    showReleaseDate: '2026-03-01',
    seasonTitle: '',
    seasonNumber: '1',
    seasonRuntime: '380',
    simulateFailure: false,
  });

  async function loadCurrentList(tab = subTab) {
    if (tab === 'acid') return;
    setLoading(true);
    try {
      const endpoint =
        tab === 'movies'
          ? '/api/movies?limit=10'
          : tab === 'tv-shows'
            ? '/api/tv-shows?limit=10'
            : '/api/seasons?limit=10';
      const res = await apiRequest(endpoint);
      setItems(res.items || []);
    } catch (err) {
      setFeedback({ type: 'error', text: `[HTTP ${err.statusCode || 500}] ${err.message}` });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setEditingId(null);
    loadCurrentList(subTab);
  }, [subTab]);

  function notifySuccess(text) {
    setFeedback({ type: 'success', text });
    onDataMutated();
  }

  function notifyError(err) {
    setFeedback({
      type: 'error',
      text: `[HTTP ${err.statusCode || 500} • ${err.code || 'ERROR'}] ${err.message}${
        err.requestId ? ` (requestId: ${err.requestId})` : ''
      }`,
    });
  }

  async function submitMovie(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        ...movieForm,
        runtime: movieForm.runtime ? Number(movieForm.runtime) : null,
      };
      if (editingId) {
        await apiRequest(`/api/movies/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notifySuccess(`Película #${editingId} actualizada correctamente.`);
      } else {
        const created = await apiRequest('/api/movies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notifySuccess(`Película creada con ID #${created.id}.`);
      }
      setEditingId(null);
      setMovieForm({
        title: '',
        original_title: '',
        release_date: '2026-01-15',
        runtime: '112',
        locale: 'es',
        available_globally: true,
      });
      loadCurrentList('movies');
    } catch (err) {
      notifyError(err);
    }
  }

  async function submitShow(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editingId) {
        await apiRequest(`/api/tv-shows/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(showForm),
        });
        notifySuccess(`Serie #${editingId} actualizada correctamente.`);
      } else {
        const created = await apiRequest('/api/tv-shows', {
          method: 'POST',
          body: JSON.stringify(showForm),
        });
        notifySuccess(`Serie creada con ID #${created.id}.`);
      }
      setEditingId(null);
      setShowForm({
        title: '',
        original_title: '',
        release_date: '2026-02-01',
        locale: 'es',
        available_globally: true,
      });
      loadCurrentList('tv-shows');
    } catch (err) {
      notifyError(err);
    }
  }

  async function submitSeason(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        ...seasonForm,
        season_number: Number(seasonForm.season_number),
        tv_show_id: Number(seasonForm.tv_show_id),
        runtime: seasonForm.runtime ? Number(seasonForm.runtime) : null,
      };
      if (editingId) {
        await apiRequest(`/api/seasons/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notifySuccess(`Temporada #${editingId} actualizada correctamente.`);
      } else {
        const created = await apiRequest('/api/seasons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notifySuccess(`Temporada creada con ID #${created.id}.`);
      }
      setEditingId(null);
      setSeasonForm({
        title: '',
        season_number: '1',
        tv_show_id: '',
        release_date: '2026-02-01',
        runtime: '420',
      });
      loadCurrentList('seasons');
    } catch (err) {
      notifyError(err);
    }
  }

  async function submitAcid(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest('/api/tv-shows/with-first-season', {
        method: 'POST',
        body: JSON.stringify({
          tvShow: {
            title: acidForm.showTitle,
            locale: acidForm.showLocale,
            release_date: acidForm.showReleaseDate,
            available_globally: true,
          },
          firstSeason: {
            title: acidForm.seasonTitle,
            season_number: Number(acidForm.seasonNumber),
            runtime: acidForm.seasonRuntime ? Number(acidForm.seasonRuntime) : null,
            release_date: acidForm.showReleaseDate,
          },
          simulateFailure: acidForm.simulateFailure,
        }),
      });
      notifySuccess(
        `Transacción COMMIT exitosa: Serie #${res.tv_show.id} ("${res.tv_show.title}") + Temporada #${res.first_season.id} ("${res.first_season.title}").`
      );
      setAcidForm((f) => ({ ...f, showTitle: '', seasonTitle: '', simulateFailure: false }));
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleDelete(id) {
    setFeedback(null);
    const base =
      subTab === 'movies'
        ? '/api/movies'
        : subTab === 'tv-shows'
          ? '/api/tv-shows'
          : '/api/seasons';
    try {
      await apiRequest(`${base}/${id}`, { method: 'DELETE' });
      notifySuccess(`Registro #${id} eliminado lógicamente (soft delete).`);
      loadCurrentList(subTab);
    } catch (err) {
      notifyError(err);
    }
  }

  return (
    <section className="section-box glass-surface">
      <div className="section-header">
        <div>
          <h2>Panel de Administración (RBAC: {user?.role?.toUpperCase()})</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            {user?.role === 'admin'
              ? 'Tienes privilegios completos de escritura (CRUD + Transacción ACID).'
              : 'Modo Viewer (solo lectura): intentar mutar datos devolverá HTTP 403 controlado desde el backend.'}
          </p>
        </div>

        <button type="button" className="btn-pill" onClick={() => loadCurrentList(subTab)}>
          <RefreshCw size={14} /> Recargar
        </button>
      </div>

      <div className="nav-tabs" style={{ marginBottom: 22, flexWrap: 'wrap' }}>
        {ADMIN_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`nav-tab ${subTab === t.id ? 'active' : ''}`}
            onClick={() => {
              setSubTab(t.id);
              setFeedback(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className={`status-banner ${feedback.type}`}>{feedback.text}</div>
      )}

      {subTab === 'movies' && (
        <form onSubmit={submitMovie} style={{ marginBottom: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label>Título *</label>
              <input
                value={movieForm.title}
                onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                placeholder="Ej. Horizon Zero"
                required
              />
            </div>
            <div className="field">
              <label>Título original</label>
              <input
                value={movieForm.original_title}
                onChange={(e) => setMovieForm({ ...movieForm, original_title: e.target.value })}
                placeholder="Opcional"
              />
            </div>
            <div className="field">
              <label>Estreno (YYYY-MM-DD)</label>
              <input
                type="date"
                value={movieForm.release_date}
                onChange={(e) => setMovieForm({ ...movieForm, release_date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Duración (min)</label>
              <input
                type="number"
                value={movieForm.runtime}
                onChange={(e) => setMovieForm({ ...movieForm, runtime: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Idioma (locale)</label>
              <input
                value={movieForm.locale}
                onChange={(e) => setMovieForm({ ...movieForm, locale: e.target.value })}
                maxLength={10}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn-pill btn-primary">
              <Plus size={15} /> {editingId ? `Guardar cambios (#${editingId})` : 'Crear Película'}
            </button>
            {editingId && (
              <button type="button" className="btn-pill" onClick={() => setEditingId(null)}>
                Cancelar edición
              </button>
            )}
          </div>
        </form>
      )}

      {subTab === 'tv-shows' && (
        <form onSubmit={submitShow} style={{ marginBottom: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label>Título único de Serie *</label>
              <input
                value={showForm.title}
                onChange={(e) => setShowForm({ ...showForm, title: e.target.value })}
                placeholder="Ej. Distributed Chronicles"
                required
              />
            </div>
            <div className="field">
              <label>Título original</label>
              <input
                value={showForm.original_title}
                onChange={(e) => setShowForm({ ...showForm, original_title: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Estreno (YYYY-MM-DD)</label>
              <input
                type="date"
                value={showForm.release_date}
                onChange={(e) => setShowForm({ ...showForm, release_date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Idioma (locale)</label>
              <input
                value={showForm.locale}
                onChange={(e) => setShowForm({ ...showForm, locale: e.target.value })}
                maxLength={10}
              />
            </div>
          </div>
          <button type="submit" className="btn-pill btn-primary">
            <Plus size={15} /> {editingId ? `Guardar Serie (#${editingId})` : 'Crear Serie'}
          </button>
        </form>
      )}

      {subTab === 'seasons' && (
        <form onSubmit={submitSeason} style={{ marginBottom: 24 }}>
          <div className="form-grid">
            <div className="field">
              <label>Título de Temporada *</label>
              <input
                value={seasonForm.title}
                onChange={(e) => setSeasonForm({ ...seasonForm, title: e.target.value })}
                placeholder="Ej. Temporada 1"
                required
              />
            </div>
            <div className="field">
              <label>ID de Serie (tv_show_id) *</label>
              <input
                type="number"
                value={seasonForm.tv_show_id}
                onChange={(e) => setSeasonForm({ ...seasonForm, tv_show_id: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>Número de Temporada *</label>
              <input
                type="number"
                value={seasonForm.season_number}
                onChange={(e) => setSeasonForm({ ...seasonForm, season_number: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>Duración total (min)</label>
              <input
                type="number"
                value={seasonForm.runtime}
                onChange={(e) => setSeasonForm({ ...seasonForm, runtime: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" className="btn-pill btn-primary">
            <Plus size={15} /> {editingId ? `Guardar Temporada (#${editingId})` : 'Crear Temporada'}
          </button>
        </form>
      )}

      {subTab === 'acid' && (
        <form onSubmit={submitAcid}>
          <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
            Inserta atómicamente una <strong>tv_show</strong> y su primera <strong>season</strong> dentro de una transacción PostgreSQL (<code>BEGIN / COMMIT / ROLLBACK</code>).
          </p>
          <div className="form-grid">
            <div className="field">
              <label>Título de la nueva Serie *</label>
              <input
                value={acidForm.showTitle}
                onChange={(e) => setAcidForm({ ...acidForm, showTitle: e.target.value })}
                placeholder="Ej. Quantum Network"
                required
              />
            </div>
            <div className="field">
              <label>Título de la 1ª Temporada *</label>
              <input
                value={acidForm.seasonTitle}
                onChange={(e) => setAcidForm({ ...acidForm, seasonTitle: e.target.value })}
                placeholder="Ej. Quantum Network: Season 1"
              />
            </div>
            <div className="field">
              <label>Número de Temporada</label>
              <input
                type="number"
                value={acidForm.seasonNumber}
                onChange={(e) => setAcidForm({ ...acidForm, seasonNumber: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Duración (min)</label>
              <input
                type="number"
                value={acidForm.seasonRuntime}
                onChange={(e) => setAcidForm({ ...acidForm, seasonRuntime: e.target.value })}
              />
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={acidForm.simulateFailure}
              onChange={(e) => setAcidForm({ ...acidForm, simulateFailure: e.target.checked })}
            />
            <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Forzar fallo controlado en la 2ª inserción (demuestra ROLLBACK real en PostgreSQL)
            </span>
          </label>

          <button type="submit" className="btn-pill btn-primary">
            <Database size={15} /> Ejecutar Transacción ACID
          </button>
        </form>
      )}

      {subTab !== 'acid' && (
        <>
          {loading ? (
            <TableSkeleton rows={5} />
          ) : (
            <div className="table-wrap">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Título</th>
                    <th>Detalle</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id}>
                      <td>#{row.id}</td>
                      <td>
                        <strong>{row.title}</strong>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {subTab === 'movies' && `${row.runtime || '—'} min • ${row.locale || 'global'}`}
                        {subTab === 'tv-shows' && `${row.active_seasons_count || 0} temp. activas`}
                        {subTab === 'seasons' &&
                          `Serie #${row.tv_show_id} (${row.tv_show_title || ''}) • T${row.season_number || '?'}`}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn-pill"
                            onClick={() => {
                              setEditingId(row.id);
                              if (subTab === 'movies') {
                                setMovieForm({
                                  title: row.title || '',
                                  original_title: row.original_title || '',
                                  release_date: row.release_date ? String(row.release_date).slice(0, 10) : '',
                                  runtime: row.runtime ? String(row.runtime) : '',
                                  locale: row.locale || '',
                                  available_globally: Boolean(row.available_globally),
                                });
                              } else if (subTab === 'tv-shows') {
                                setShowForm({
                                  title: row.title || '',
                                  original_title: row.original_title || '',
                                  release_date: row.release_date ? String(row.release_date).slice(0, 10) : '',
                                  locale: row.locale || '',
                                  available_globally: Boolean(row.available_globally),
                                });
                              } else {
                                setSeasonForm({
                                  title: row.title || '',
                                  season_number: String(row.season_number || 1),
                                  tv_show_id: String(row.tv_show_id || ''),
                                  release_date: row.release_date ? String(row.release_date).slice(0, 10) : '',
                                  runtime: row.runtime ? String(row.runtime) : '',
                                });
                              }
                            }}
                          >
                            <Edit3 size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            className="btn-pill btn-danger"
                            onClick={() => handleDelete(row.id)}
                          >
                            <Trash2 size={13} /> Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
