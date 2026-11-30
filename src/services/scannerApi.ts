import type { WasteClassificationPayload } from '../types/waste';
import { normalizeGeminiScanPayload } from '../utils/ecoLogic';

export async function analyzeWasteImage(
  idToken: string,
  imageBase64: string,
  mimeType: string
): Promise<WasteClassificationPayload> {
  const response = await fetch('/api/scan-waste', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const errorMessage =
      typeof data.error === 'string' && data.error.trim().length > 0
        ? data.error
        : 'Unable to classify the image right now. Please try again.';
    throw new Error(errorMessage);
  }

  return normalizeGeminiScanPayload(data);
}
