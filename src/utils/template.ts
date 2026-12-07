import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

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

/**
 * Membuat file template CSV pada perangkat mobile.
 */
export function buildTemplateFile(
  kind: InsertKind,
): string {
  const template = buildTemplate(kind);

  const file = new File(
    Paths.cache,
    template.fileName,
  );

  file.create({
    overwrite: true,
  });

  file.write(template.content);

  return file.uri;
}

/**
 * Mengunduh template pada web atau membuka
 * menu penyimpanan dan sharing pada mobile.
 */
export async function downloadTemplate(
  kind: InsertKind,
): Promise<void> {
  const template = buildTemplate(kind);

  if (Platform.OS === 'web') {
    const blob = new Blob(
      [template.content],
      {
        type: 'text/csv;charset=utf-8',
      },
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    try {
      link.href = url;
      link.download = template.fileName;

      document.body.appendChild(link);
      link.click();
    } finally {
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }

    return;
  }

  const available =
    await Sharing.isAvailableAsync();

  if (!available) {
    throw new Error(
      'Penyimpanan atau berbagi file tidak tersedia pada perangkat ini.',
    );
  }

  const uri = buildTemplateFile(kind);

  await Sharing.shareAsync(uri, {
    mimeType: template.mimeType,
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Simpan Template CSV',
  });
}