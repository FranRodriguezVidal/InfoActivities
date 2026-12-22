import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import type { ImportPreviewRow, Participant, ParticipantValidationStatus } from '../types';

const fieldAliases = {
  nombre: ['nombre','first_name','first','firstName','name'],
  nombreCompleto: ['nombre_y_apellidos','nombre_apellidos','nombre_completo','fullname','full_name','participante'],
  apellidos: ['apellidos','apellido','last_name','lastName','surname','family_name'],
  email: ['email','correo','correo_electronico','mail','e_mail'],
  telefono: ['telefono','phone','mobile','movil','tel','tlf','telefono_movil','numero_telefono'],
  fechaNacimiento: ['fecha_nacimiento','fechaNacimiento','birthdate','birth_date','nacimiento','cumpleanos','fecha','fecha_de_nacimiento'],
  dni: ['dni','dni_nie','documento','documento_identidad','nif','nie','documento_identidad_nie'],
  aceptaProteccionDatos: ['acepta_proteccion_de_datos','proteccion_de_datos','proteccion_datos','proteccion_de_los_datos','acepta_proteccion','tratamiento_de_datos','privacidad','rgpd','gdpr','lopd','consentimiento_datos','acepta_datos','acepta_privacidad'],
  aceptaUsoImagen: ['acepta_uso_de_imagen','uso_de_imagen','uso_imagen','acepta_imagen','imagen_y_video','uso_de_fotografia','derechos_de_imagen','cesion_imagen','consentimiento_imagen','autorizacion_imagen'],
};

const normalizeText = (value: unknown): string => {
  if (value == null) return '';
  return String(value).trim().replace(/\s+/g, ' ');
};

const removeAccents = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const normalizeKey = (value: string): string => removeAccents(value.toLowerCase()).replace(/[^a-z0-9]/g, '');

const getNormalizedValue = (row: Record<string, unknown>, aliases: string[]): string => {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const match = keys.find((key) => normalizeKey(key) === normalizeKey(alias));
    if (match) {
      return normalizeText(row[match]);
    }
  }

  const normalizedAliases = aliases.map(normalizeKey);
  const semanticMatch = keys.find((key) => {
    const normalizedKey = normalizeKey(key);
    if (normalizedKey.includes('rgpd') || normalizedKey.includes('lopd') || normalizedKey.includes('gdpr')) {
      return normalizedAliases.some((alias) => alias.includes('rgpd') || alias.includes('lopd') || alias.includes('gdpr'));
    }
    if (normalizedKey.includes('proteccion') && normalizedKey.includes('datos')) {
      return normalizedAliases.some((alias) => alias.includes('proteccion') && alias.includes('datos'));
    }
    if ((normalizedKey.includes('imagen') || normalizedKey.includes('fotografia')) && (normalizedKey.includes('uso') || normalizedKey.includes('acepta') || normalizedKey.includes('cesion') || normalizedKey.includes('autorizacion'))) {
      return normalizedAliases.some((alias) => alias.includes('imagen') || alias.includes('fotografia'));
    }
    return false;
  });
  if (semanticMatch) {
    return normalizeText(row[semanticMatch]);
  }
  return '';
};

const normalizeDateToIso = (value: unknown): string => {
  const raw = normalizeText(value);
  if (!raw) return '';
  const candidate = raw.replace(/\s+/g, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    return candidate;
  }
  const compact = candidate.replace(/[^\d]/g, '');
  if (/^\d{8}$/.test(compact)) {
    const day = compact.slice(0, 2);
    const month = compact.slice(2, 4);
    const year = compact.slice(4, 8);
    return `${year}-${month}-${day}`;
  }
  const parts = candidate.split(/[\/.-]/).filter(Boolean);
  if (parts.length === 3) {
    const [first, second, third] = parts;
    const year = third.length === 4 ? third : first.length === 4 ? first : '';
    const month = year === third ? second : first;
    const day = year === third ? first : second;
    if (year && month && day) {
      const monthNum = Number(month);
      const dayNum = Number(day);
      if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
        return `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      }
    }
  }
  return '';
};

const normalizePhone = (value: unknown): string => {
  const raw = normalizeText(value);
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const trimmed = digits.startsWith('34') && digits.length === 11 ? digits.slice(2) : digits;
  if (trimmed.length === 9) return trimmed;
  return trimmed.length >= 9 ? trimmed.slice(-9) : '';
};

const normalizeDni = (value: unknown): string => normalizeDocumentId(value);

const toDisplayName = (value: string): string => {
  if (!value) return '';
  return value
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const splitFullName = (fullName: string): { nombre: string; apellidos: string } => {
  const parts = toDisplayName(fullName).split(' ').filter(Boolean);
  if (parts.length <= 1) return { nombre: parts[0] ?? '', apellidos: '' };

  const normalizedParts = parts.map((part) => removeAccents(part.toLowerCase()));
  const compoundFirstNames = new Set([
    'jose luis', 'jose manuel', 'jose maria', 'maria jose', 'maria carmen',
    'maria angeles', 'maria luisa', 'juan carlos', 'juan jose', 'ana maria',
    'luis miguel', 'carlos alberto',
  ]);
  const firstTwo = normalizedParts.slice(0, 2).join(' ');
  const firstThree = normalizedParts.slice(0, 3).join(' ');
  const nameLength = firstThree === 'maria del carmen'
    ? 3
    : compoundFirstNames.has(firstTwo)
      ? 2
      : 1;

  return {
    nombre: parts.slice(0, nameLength).join(' '),
    apellidos: parts.slice(nameLength).join(' '),
  };
};

const isValidCalendarDate = (dateValue: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return false;
  const [year, month, day] = dateValue.split('-').map(Number);
  const candidate = new Date(year, month - 1, day);
  return candidate.getFullYear() === year && candidate.getMonth() === month - 1 && candidate.getDate() === day;
};

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const isValidPhone = (value: string): boolean => /^\d{9}$/.test(value);

const isValidDni = (value: string): boolean => /^[0-9]{8}[A-Z]$/.test(value);
const isValidNie = (value: string): boolean => /^[XYZ][0-9]{7}[A-Z]$/.test(value);
const isValidDocumentId = (value: string): boolean => isValidDni(value) || isValidNie(value);

const normalizeDocumentId = (value: unknown): string => {
  const raw = normalizeText(value);
  if (!raw) return '';

  const normalized = raw.replace(/\s+/g, '').toUpperCase();
  if (!normalized) return '';

  const firstChar = normalized.charAt(0);
  if (/[XYZ]/.test(firstChar) && normalized.length === 9) {
    return normalized;
  }

  if (/^\d{8}[A-Z]?$/.test(normalized) && normalized.length === 9) {
    return normalized;
  }

  return normalized;
};

const isValidParticipantDni = (value: string): boolean => !value || isValidDocumentId(value);

export function normalizeParticipantRow(row: Record<string, unknown>): { participant: Partial<Participant>; validation: ParticipantValidationStatus } {
  const fullName = getNormalizedValue(row, fieldAliases.nombreCompleto);
  const explicitNombre = toDisplayName(getNormalizedValue(row, fieldAliases.nombre));
  const explicitApellidos = toDisplayName(getNormalizedValue(row, fieldAliases.apellidos));
  const splitName = splitFullName(fullName);
  const nombre = explicitNombre || splitName.nombre;
  const apellidos = explicitApellidos || splitName.apellidos;
  const email = normalizeText(getNormalizedValue(row, fieldAliases.email)).toLowerCase();
  const telefono = normalizePhone(getNormalizedValue(row, fieldAliases.telefono));
  const fechaNacimiento = normalizeDateToIso(getNormalizedValue(row, fieldAliases.fechaNacimiento));
  const dni = normalizeDni(getNormalizedValue(row, fieldAliases.dni));
  const parseConsent = (value: string): boolean | undefined => {
    if (!value) return undefined;
    const normalized = removeAccents(value.trim().toLowerCase());
    if (['si', 'sí', 'yes', 'true', '1', 'acepta', 'acepto'].includes(normalized)) return true;
    if (['no', 'false', '0', 'rechaza', 'no acepta'].includes(normalized)) return false;
    return undefined;
  };
  const aceptaProteccionDatos = parseConsent(getNormalizedValue(row, fieldAliases.aceptaProteccionDatos));
  const aceptaUsoImagen = parseConsent(getNormalizedValue(row, fieldAliases.aceptaUsoImagen));
  const knownKeys = new Set(Object.values(fieldAliases).flat().map(normalizeKey));
  const extras = Object.fromEntries(
    Object.entries(row)
      .filter(([key, value]) => !knownKeys.has(normalizeKey(key)) && normalizeText(value))
      .map(([key, value]) => [key.trim(), typeof value === 'number' ? value : normalizeText(value)]),
  );

  const validation: ParticipantValidationStatus = {
    nombre: !!nombre,
    apellidos: !!apellidos,
    email: !!email && isValidEmail(email),
    telefono: !telefono || isValidPhone(telefono),
    fechaNacimiento: !!fechaNacimiento && isValidCalendarDate(fechaNacimiento),
    valid: !!nombre && !!apellidos && !!email && isValidEmail(email) && (!!fechaNacimiento && isValidCalendarDate(fechaNacimiento)),
    issues: [
      !nombre ? 'Falta el nombre.' : '',
      !apellidos ? 'Falta el apellido.' : '',
      !email ? 'Falta el email.' : !isValidEmail(email) ? 'El email no es válido.' : '',
      !!telefono && !isValidPhone(telefono) ? 'El teléfono no tiene 9 dígitos válidos.' : '',
      !fechaNacimiento ? 'Falta la fecha de nacimiento.' : !isValidCalendarDate(fechaNacimiento) ? 'La fecha no es válida.' : '',
    ].filter(Boolean),
  };

  if (dni && !isValidParticipantDni(dni)) {
    validation.issues.push('El documento debe ser un DNI o NIE válido (8 dígitos + letra, o X/Y/Z + 7 dígitos + letra).');
    validation.valid = false;
  }

  return {
    participant: {
      nombre: nombre || undefined,
      apellidos: apellidos || undefined,
      email: email || undefined,
      telefono: telefono || undefined,
      dni: dni || undefined,
      fechaNacimiento: fechaNacimiento || undefined,
      aceptaProteccionDatos,
      aceptaUsoImagen,
      extras: Object.keys(extras).length ? extras : undefined,
    },
    validation,
  };
}

export function parseCsvFile(file: File): Promise<ImportPreviewRow[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<ImportPreviewRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data }) => resolve(data),
      error: (error) => reject(error),
    });
  });
}

export function parseXlsxFile(file: File): Promise<ImportPreviewRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<ImportPreviewRow>(sheet, { defval: null });
        resolve(rows);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo Excel.'));
    reader.readAsArrayBuffer(file);
  });
}

export function exportCsv(rows: Record<string, unknown>[]): string {
  return Papa.unparse(rows);
}

export function exportXlsx(rows: Record<string, unknown>[]): Blob {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Datos');
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function detectDuplicateEmails(rows: ImportPreviewRow[], emailKey = 'email'): ImportPreviewRow[] {
  const memo = new Set<string>();
  return rows.filter((row) => {
    const email = String(row[emailKey] ?? '').trim().toLowerCase();
    if (!email) return false;
    if (memo.has(email)) return true;
    memo.add(email);
    return false;
  });
}

export function findParticipantDuplicateMatch(participant: Partial<Participant>, existingParticipants: Participant[]): Participant | null {
  const normalizedEmail = (participant.email ?? '').trim().toLowerCase();
  const normalizedDni = (participant.dni ?? '').trim().toUpperCase();
  const normalizedPhone = normalizePhone(participant.telefono);
  const normalizedNombre = removeAccents((participant.nombre ?? '').trim().toLowerCase());
  const normalizedApellidos = removeAccents((participant.apellidos ?? '').trim().toLowerCase());
  const normalizedBirthDate = (participant.fechaNacimiento ?? '').trim();

  let bestMatch: Participant | null = null;
  let bestScore = 0;

  for (const existing of existingParticipants) {
    let score = 0;

    if (normalizedEmail && existing.email && normalizedEmail === existing.email.trim().toLowerCase()) {
      score += 60;
    }

    if (normalizedDni && existing.dni && normalizedDni === existing.dni.trim().toUpperCase()) {
      score += 40;
    }

    if (normalizedPhone && existing.telefono && normalizedPhone === normalizePhone(existing.telefono)) {
      score += 55;
    }

    const existingNombre = removeAccents((existing.nombre ?? '').trim().toLowerCase());
    const existingApellidos = removeAccents((existing.apellidos ?? '').trim().toLowerCase());
    const existingBirthDate = (existing.fechaNacimiento ?? '').trim();

    if (normalizedNombre && existingNombre && normalizedNombre === existingNombre) {
      score += 20;
    }

    if (normalizedApellidos && existingApellidos && normalizedApellidos === existingApellidos) {
      score += 20;
    }

    if (normalizedBirthDate && existingBirthDate && normalizedBirthDate === existingBirthDate) {
      score += 20;
    }

    if (score > bestScore) {
      bestMatch = existing;
      bestScore = score;
    }
  }

  return bestScore >= 50 ? bestMatch : null;
}
