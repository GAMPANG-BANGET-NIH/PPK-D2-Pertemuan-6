
import {
    INSERT_HEADERS,
    type InsertKind,
} from '../services/bulk-insert';

export type InsertTemplate = {
  fileName: string;
  mimeType: string;
  content: string;
};

const TEMPLATE_NAMES: Record<InsertKind, string> = {
  laboratories: 'template_laboratorium.csv',
  praktikan: 'template_praktikan.csv',
  asprak: 'template_asprak.csv',
};

/**
 * Menghasilkan template CSV sesuai jenis bulk insert.
 */
export function buildTemplate(
  kind: InsertKind,
): InsertTemplate {
  const headers = INSERT_HEADERS[kind];

  const content =
    '\uFEFF' + headers.join(',') + '\r\n';

  return {
    fileName: TEMPLATE_NAMES[kind],
    mimeType: 'text/csv',
    content,
  };
}
