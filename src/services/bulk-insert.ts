
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  isValidEmail,
  validateLabMemberInput,
  type LabMemberInput,
} from './aslab';

import {
  validateAslabLaboratoriumInput,
  type AslabLaboratoriumInput,
} from './laboratorium';

// ======================================================
// 01 — TYPES AND CONSTANTS
// ======================================================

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

export type SelectedCsvFile = {
  name: string;
  content: string;
};

const MAX_CSV_SIZE = 2 * 1024 * 1024;

const COLUMN_COUNT_ERROR =
  'Jumlah kolom tidak sesuai dengan header.';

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
    'email',
    'name',
    'classId',
  ],
  asprak: [
    'email',
    'name',
  ],
};

/**
 * Daftar kolom yang diizinkan per jenis bulk insert.
 * Praktikan & Asprak memakai `email` sebagai kolom utama template,
 * sambil tetap mendukung kolom `uid` untuk kompatibilitas CSV lama.
 */
export const ALLOWED_INSERT_HEADERS: Record<
  InsertKind,
  readonly string[]
> = {
  laboratories: INSERT_HEADERS.laboratories,
  praktikan: ['email', 'uid', 'name', 'classId'],
  asprak: ['email', 'uid', 'name'],
};

/** Mengembalikan daftar field yang ditampilkan/diedit untuk sebuah baris review. */
export function getRowEditableFields(
  row: ParsedRow,
  kind: InsertKind,
): readonly string[] {
  if (kind === 'laboratories') {
    return INSERT_HEADERS.laboratories;
  }

  const hasEmailKey = Object.prototype.hasOwnProperty.call(row.values, 'email');
  const hasUidKey = Object.prototype.hasOwnProperty.call(row.values, 'uid');

  if (kind === 'praktikan') {
    if (hasUidKey && !hasEmailKey) return ['uid', 'name', 'classId'];
    if (hasUidKey && hasEmailKey) return ['email', 'uid', 'name', 'classId'];
    return ['email', 'name', 'classId'];
  }

  if (hasUidKey && !hasEmailKey) return ['uid', 'name'];
  if (hasUidKey && hasEmailKey) return ['email', 'uid', 'name'];
  return ['email', 'name'];
}

// ======================================================
// 02 — CSV PARSER
// ======================================================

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
      throw new Error(
        'Format kutipan CSV tidak valid.',
      );
    }

    if (char === '"') {
      if (field.length > 0) {
        throw new Error(
          'Format kutipan CSV tidak valid.',
        );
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
    throw new Error(
      'Tanda kutip CSV belum ditutup.',
    );
  }

  row.push(field.trim());

  if (row.some((value) => value !== '')) {
    rows.push(row);
  }

  return rows;
}

// ======================================================
// 03 — CSV STRUCTURE VALIDATION
// ======================================================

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

  const allowedHeaders = ALLOWED_INSERT_HEADERS[kind];
  const headers = rows[0];

  const duplicateHeaders = headers.filter(
    (header, index) =>
      headers.indexOf(header) !== index,
  );

  if (duplicateHeaders.length > 0) {
    throw new Error(
      'Terdapat header CSV yang duplikat.',
    );
  }

  const unknownHeaders = headers.filter(
    (header) => !allowedHeaders.includes(header),
  );

  if (unknownHeaders.length > 0) {
    throw new Error(
      `Kolom tidak dikenali: ${unknownHeaders.join(', ')}.`,
    );
  }

  if (kind === 'laboratories') {
    const missingHeaders = INSERT_HEADERS.laboratories.filter(
      (header) => !headers.includes(header),
    );

    if (missingHeaders.length > 0) {
      throw new Error(
        `Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}.`,
      );
    }
  } else {
    const hasEmail = headers.includes('email');
    const hasUid = headers.includes('uid');

    if (!hasEmail && !hasUid) {
      throw new Error(
        'Kolom wajib tidak ditemukan: email (atau uid).',
      );
    }

    if (!hasEmail && hasUid) {
      const legacyRequired =
        kind === 'praktikan'
          ? ['uid', 'name', 'classId']
          : ['uid', 'name'];
      const missingLegacy = legacyRequired.filter(
        (header) => !headers.includes(header),
      );
      if (missingLegacy.length > 0) {
        throw new Error(
          `Kolom wajib tidak ditemukan: ${missingLegacy.join(', ')}.`,
        );
      }
    }
  }

  if (rows.length === 1) {
    throw new Error(
      'File CSV tidak memiliki baris data.',
    );
  }

  return rows.slice(1).map((row, index) => {
    const values: Record<string, string> = {};
    const errors: string[] = [];

    if (row.length !== headers.length) {
      errors.push(COLUMN_COUNT_ERROR);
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

// ======================================================
// 04 — DATA CONVERSION
// ======================================================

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

  if (
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)
  ) {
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

    latitude:
      parseNullableNumber(values.latitude),

    longitude:
      parseNullableNumber(values.longitude),

    radiusMeters:
      parseNullableNumber(values.radiusMeters),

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
  const email = row.values.email?.trim().toLowerCase() ?? '';
  return {
    uid: row.values.uid?.trim() ?? '',
    ...(email ? { email } : {}),
    name: row.values.name?.trim() ?? '',

    ...(role === 'praktikan'
      ? {
          classId:
            row.values.classId?.trim() ?? '',
        }
      : {}),
  };
}

// ======================================================
// 05 — ROW VALIDATION
// ======================================================

function validateMemberRow(
  row: ParsedRow,
  role: 'praktikan' | 'asprak',
): string | null {
  const input = toMemberInput(row, role);
  const email = input.email ?? '';
  const uid = input.uid;

  if (email) {
    if (!isValidEmail(email)) {
      return 'Format email tidak valid.';
    }
    if (uid && uid.includes('/')) {
      return 'UID anggota tidak valid.';
    }
    return null;
  }

  if (uid) {
    return validateLabMemberInput(input, role);
  }

  const hasEmailCol = Object.prototype.hasOwnProperty.call(row.values, 'email');
  return hasEmailCol
    ? 'Email anggota tidak boleh kosong.'
    : 'UID anggota tidak boleh kosong.';
}

/**
 * Memvalidasi isi baris berdasarkan jenis insert.
 */
export function validateParsedRow(
  row: ParsedRow,
  kind: InsertKind,
): ParsedRow {
  const errors: string[] = row.errors.filter(
    (error) => error === COLUMN_COUNT_ERROR,
  );

  const validationError =
    kind === 'laboratories'
      ? validateAslabLaboratoriumInput(
          toLaboratoryInput(row),
        )
      : validateMemberRow(row, kind);

  if (validationError) {
    errors.push(validationError);
  }

  return {
    ...row,
    errors,
    accepted:
      errors.length === 0 && row.accepted,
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

// ======================================================
// 06 — CSV FILE VALIDATION
// ======================================================

/**
 * Memvalidasi nama dan ukuran file CSV.
 */
function validateCsvFile(
  name: string,
  size?: number,
): void {
  if (!name.toLowerCase().endsWith('.csv')) {
    throw new Error(
      'Pilih file dengan format CSV.',
    );
  }

  if (
    size !== undefined &&
    size > MAX_CSV_SIZE
  ) {
    throw new Error(
      'Ukuran file CSV maksimal 2 MB.',
    );
  }

  if (size === 0) {
    throw new Error('File CSV kosong.');
  }
}

/**
 * Memastikan isi file CSV tidak kosong.
 */
function validateCsvContent(
  content: string,
): string {
  const normalized = content.replace(/^\uFEFF/, '');

  if (!normalized.trim()) {
    throw new Error('File CSV kosong.');
  }

  return content;
}

// ======================================================
// 07 — CSV FILE PICKER
// ======================================================

/**
 * Memilih dan membaca file CSV dari perangkat.
 * Mendukung Android, iOS, dan web.
 *
 * Mengembalikan null apabila pemilihan dibatalkan.
 * File dibaca secara lokal tanpa upload ke server.
 */
export async function pickCsvFile():
  Promise<SelectedCsvFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });

  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];

  if (!asset) {
    throw new Error('File tidak ditemukan.');
  }

  validateCsvFile(
    asset.name,
    asset.size ?? asset.file?.size,
  );

  let content: string;

  if (Platform.OS === 'web') {
    if (!asset.file) {
      throw new Error(
        'File CSV tidak dapat dibaca.',
      );
    }

    validateCsvFile(
      asset.name,
      asset.file.size,
    );

    content = await asset.file.text();
  } else {
    const file = new File(asset.uri);

    if (!file.exists) {
      throw new Error(
        'File CSV tidak ditemukan pada perangkat.',
      );
    }

    validateCsvFile(
      asset.name,
      file.size,
    );

    content = await file.text();
  }

  return {
    name: asset.name,
    content: validateCsvContent(content),
  };
}
