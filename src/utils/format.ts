export function formatDate(date: string | null | undefined): string {
  if (!date) return 'Sin fecha';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(parsed);
}

export function getInitials(fullName?: string): string {
  if (!fullName) return 'IA';
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || 'IA';
}

export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    admin: 'Administrador',
    volunteer: 'Voluntario',
    guest: 'Voluntario invitado',
  };
  return labels[role] ?? role;
}
