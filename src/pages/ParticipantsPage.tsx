import { useState } from 'react';
import { Plus, Search, UserRoundPlus } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { formatDate } from '../utils/format';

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
        <button type="button" className="secondary-button"><Plus size={16} /> Crear participante</button>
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
                <span>{formatDate(participant.fechaNacimiento)}</span>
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
