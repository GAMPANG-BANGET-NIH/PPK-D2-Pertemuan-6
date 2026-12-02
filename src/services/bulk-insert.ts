import {
    validateLabMemberInput,
    type LabMemberInput,
} from './aslab';

import {
    validateAslabLaboratoriumInput,
    type AslabLaboratoriumInput,
} from './laboratorium';
export type InsertKind =
  | 'laboratories'
  | 'praktikan'
  | 'asprak';

export type ParsedRow = {
  rowNumber: number;
  values: Record<string, string>;
  errors: string[];
  accepted: boolean;
};

export const INSERT_HEADERS: Record<
  InsertKind,
  readonly string[]
> = {
  laboratories: [
    'name',
    'mataKuliah',
    'latitude',
    'longitude',
    'radiusMeters',
    'gracePeriodMinutes',
    'lateFineAmount',
  ],
  praktikan: [
    'uid',
    'name',
    'classId',
  ],
  asprak: [
    'uid',
    'name',
  ],
};

/**
 * Memecah CSV menjadi baris dan kolom.
 * Mendukung tanda kutip, koma dalam nilai,
 * escaped quotes, CRLF, dan UTF-8 BOM.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let quoteClosed = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
        quoteClosed = true;
      } else {
        field += char;
      }

      continue;
    }

    if (
      quoteClosed &&
      char !== ',' &&
      char !== '\n' &&
      char !== '\r'
    ) {
      throw new Error('Format kutipan CSV tidak valid.');
    }

    if (char === '"') {
      if (field.length > 0) {
        throw new Error('Format kutipan CSV tidak valid.');
      }

      inQuotes = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
      quoteClosed = false;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && next === '\n') {
        i++;
      }

      row.push(field.trim());

      if (row.some((value) => value !== '')) {
        rows.push(row);
      }

      row = [];
      field = '';
      quoteClosed = false;
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error('Tanda kutip CSV belum ditutup.');
  }

  row.push(field.trim());

  if (row.some((value) => value !== '')) {
    rows.push(row);
  }

  return rows;
}

/**
 * Memvalidasi struktur CSV berdasarkan jenis insert.
 */
export function parseInsertText(
  text: string,
  kind: InsertKind,
): ParsedRow[] {
  const rows = parseCsv(text);

  if (rows.length === 0) {
    throw new Error('File CSV kosong.');
  }

  const expectedHeaders = INSERT_HEADERS[kind];
  const headers = rows[0];

  const duplicateHeaders = headers.filter(
    (header, index) => headers.indexOf(header) !== index,
  );

  if (duplicateHeaders.length > 0) {
    throw new Error('Terdapat header CSV yang duplikat.');
  }

  const missingHeaders = expectedHeaders.filter(
    (header) => !headers.includes(header),
  );

  if (missingHeaders.length > 0) {
    throw new Error(
      `Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}.`,
    );
  }

  const unknownHeaders = headers.filter(
    (header) => !expectedHeaders.includes(header),
  );

  if (unknownHeaders.length > 0) {
    throw new Error(
      `Kolom tidak dikenali: ${unknownHeaders.join(', ')}.`,
    );
  }

  if (rows.length === 1) {
    throw new Error('File CSV tidak memiliki baris data.');
  }

  return rows.slice(1).map((row, index) => {
    const values: Record<string, string> = {};
    const errors: string[] = [];

    if (row.length !== headers.length) {
      errors.push(
        'Jumlah kolom tidak sesuai dengan header.',
      );
    }

    headers.forEach((header, columnIndex) => {
      values[header] = row[columnIndex] ?? '';
    });

    return {
      rowNumber: index + 2,
      values,
      errors,
      accepted: false,
    };
  });
}


/**
 * Mengubah nilai CSV menjadi angka.
 * Nilai kosong dipertahankan sebagai null.
 */
function parseNullableNumber(
  value: string | undefined,
): number | null {
  const normalized = value?.trim() ?? '';

  if (normalized === '') {
    return null;
  }

  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return Number.NaN;
  }

  return Number(normalized);
}

/**
 * Konversi baris CSV menjadi input laboratorium.
 */
export function toLaboratoryInput(
  row: ParsedRow,
): AslabLaboratoriumInput {
  const values = row.values;

  return {
    name: values.name?.trim() ?? '',
    mataKuliah: values.mataKuliah?.trim() ?? '',
    latitude: parseNullableNumber(values.latitude),
    longitude: parseNullableNumber(values.longitude),
    radiusMeters: parseNullableNumber(values.radiusMeters),
    gracePeriodMinutes:
      parseNullableNumber(values.gracePeriodMinutes) ??
      Number.NaN,
    lateFineAmount:
      parseNullableNumber(values.lateFineAmount) ??
      Number.NaN,
  };
}

/**
 * Konversi baris CSV menjadi input anggota.
 */
export function toMemberInput(
  row: ParsedRow,
  role: 'praktikan' | 'asprak',
): LabMemberInput {
  return {
    uid: row.values.uid?.trim() ?? '',
    name: row.values.name?.trim() ?? '',
    ...(role === 'praktikan'
      ? { classId: row.values.classId?.trim() ?? '' }
      : {}),
  };
}

/**
 * Memvalidasi isi baris berdasarkan jenis insert.
 */
export function validateParsedRow(
  row: ParsedRow,
  kind: InsertKind,
): ParsedRow {
  const errors: string[] = row.errors.filter(
  (error) =>
    error === 'Jumlah kolom tidak sesuai dengan header.',
);

  const validationError =
    kind === 'laboratories'
      ? validateAslabLaboratoriumInput(
          toLaboratoryInput(row),
        )
      : validateLabMemberInput(
          toMemberInput(row, kind),
          kind,
        );

  if (validationError) {
    errors.push(validationError);
  }

  return {
    ...row,
    errors,
    accepted: errors.length === 0 && row.accepted,
  };
}

/**
 * Parsing sekaligus validasi seluruh baris.
 */
export function parseAndValidateInsertText(
  text: string,
  kind: InsertKind,
): ParsedRow[] {
  return parseInsertText(text, kind).map((row) =>
    validateParsedRow(row, kind),
  );
}
