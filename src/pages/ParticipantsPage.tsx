import { useState } from 'react';
import { ArrowLeft, Plus, Search, UserRoundPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { formatDate } from '../utils/format';

function getAge(fechaNacimiento?: string): number | null {
  if (!fechaNacimiento) return null;
  const birthDate = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const birthdayHasPassed =
    today.getMonth() > birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());
  if (!birthdayHasPassed) age -= 1;
  return age >= 0 ? age : null;
}

export function ParticipantsPage() {
  const { participants, createParticipant } = useAppContext();
  const [query, setQuery] = useState('');
  const [form, setForm] = useState({ nombre: '', apellidos: '', email: '', fechaNacimiento: '' });

  const filteredParticipants = participants.filter((participant) => {
    const value = query.toLowerCase();
    if (!value) return true;
    return `${participant.nombre} ${participant.apellidos} ${participant.email ?? ''}`.toLowerCase().includes(value);
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.nombre.trim() || !form.apellidos.trim()) {
      return;
    }

    createParticipant({
      nombre: form.nombre.trim(),
      apellidos: form.apellidos.trim(),
      email: form.email.trim(),
      fechaNacimiento: form.fechaNacimiento,
    });

    setForm({ nombre: '', apellidos: '', email: '', fechaNacimiento: '' });
  };

  return (
    <div className="page-shell">
      <div className="page-header split-header">
        <div>
          <p className="eyebrow">Participantes</p>
          <h2>Base de datos general</h2>
        </div>
        <div className="button-group">
          <button type="button" className="secondary-button"><Plus size={16} /> Crear participante</button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      <div className="content-grid two-columns">
        <section className="panel-block">
          <div className="block-header">
            <strong>Buscar participantes</strong>
          </div>
          <div className="search-row">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o email" />
          </div>
          <div className="list-table">
            {filteredParticipants.map((participant) => (
              <div key={participant.id} className="list-row">
                <div>
                  <strong>{participant.nombre} {participant.apellidos}</strong>
                  <small>{participant.email || 'Sin email'}</small>
                </div>
                <div className="participant-age-info">
                  <span>{formatDate(participant.fechaNacimiento)}</span>
                  {(() => {
                    const age = getAge(participant.fechaNacimiento);
                    if (age === null) return <span className="status-badge info">Edad no disponible</span>;
                    return (
                      <span className={`status-badge ${age >= 18 ? 'success' : 'warning'}`}>
                        {age >= 18 ? 'Mayor de edad' : 'Menor de edad'} · {age} años
                      </span>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel-block">
          <div className="block-header">
            <strong><UserRoundPlus size={16} /> Añadir participante</strong>
          </div>

          <form onSubmit={handleSubmit} className="form-grid compact">
            <label>
              <span>Nombre</span>
              <input value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} />
            </label>
            <label>
              <span>Apellidos</span>
              <input value={form.apellidos} onChange={(event) => setForm({ ...form, apellidos: event.target.value })} />
            </label>
            <label>
              <span>Email</span>
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
            <label>
              <span>Fecha de nacimiento</span>
              <input type="date" value={form.fechaNacimiento} onChange={(event) => setForm({ ...form, fechaNacimiento: event.target.value })} />
            </label>
            <button type="submit" className="primary-button">Guardar</button>
          </form>
        </section>
      </div>
    </div>
  );
}
