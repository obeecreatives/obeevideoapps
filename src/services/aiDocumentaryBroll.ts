import { BrollItem } from '../types/editor';

export interface GenerateDocumentaryBrollParams {
  topicOrScript: string;
  duration: number;
  clipCount: number;
  displayMode: 'cutaway' | 'overlay';
}

export interface GenerateDocumentaryBrollResponse {
  success: boolean;
  brolls?: BrollItem[];
  summary?: string;
  error?: string;
}

export async function generateDocumentaryBrolls(
  params: GenerateDocumentaryBrollParams
): Promise<GenerateDocumentaryBrollResponse> {
  const res = await fetch('/api/ai/documentary-broll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Gagal membuat B-Roll Dokumenter (HTTP ${res.status})`);
  }
  return data;
}
