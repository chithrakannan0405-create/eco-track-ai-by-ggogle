import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = [
  'Plastic',
  'Paper',
  'Cardboard',
  'Glass',
  'Metal',
  'Organic waste',
  'Electronic waste',
  'Textile',
  'Rubber',
  'Mixed waste',
  'Other',
] as const;

const ALLOWED_RECYCLABILITY = [
  'Recyclable',
  'Conditionally Recyclable',
  'Compostable',
  'Special Disposal Required',
  'Non-Recyclable',
] as const;

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 8 * 1024 * 1024; // 8MB max decoded payload

function loadFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (
      typeof raw.projectId === 'string' &&
      raw.projectId.length > 0 &&
      raw.projectId !== 'remixed-project-id'
    ) {
      return raw.projectId;
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

let aiClient: GoogleGenAI | null = null;
function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

const SYSTEM_INSTRUCTION = `You are EcoTrack AI, a precise environmental waste classification vision analyst.
Your task is to inspect an uploaded or captured photograph and classify the primary waste or recyclable item shown.

CRITICAL HONESTY RULES:
1. Never invent, guess, or fabricate a classification. If the image is blank, pitch black, severely blurry, unreadable, obstructed, or does not contain a visible physical object or waste item, you MUST set "identifiable" to false and provide an honest "unidentifiableReason".
2. Only when you can clearly observe the object, set "identifiable" to true and select exactly ONE "materialCategory" from:
   Plastic, Paper, Cardboard, Glass, Metal, Organic waste, Electronic waste, Textile, Rubber, Mixed waste, Other.
3. Choose "recyclability" from:
   Recyclable, Conditionally Recyclable, Compostable, Special Disposal Required, Non-Recyclable.
4. Confidence score must be an integer 0-100 reflecting true visual certainty.
5. Keep explanations concise, factual, and grounded only in visible features (material sheen, corrugation, resin markings, circuit boards, organic peel/scraps, fabric weave, etc.).
6. Provide practical, safe disposal instructions, 2-3 creative reuse suggestions, and 2-3 concise environmental tips.`;

function sanitizeServerClassification(raw: Record<string, unknown>) {
  const identifiable = raw.identifiable === true;
  if (!identifiable) {
    return {
      identifiable: false,
      unidentifiableReason:
        typeof raw.unidentifiableReason === 'string' && raw.unidentifiableReason.trim()
          ? raw.unidentifiableReason.trim().slice(0, 400)
          : 'No clearly identifiable waste item was detected in this image. Please capture a clearer, well-lit photo.',
      materialCategory: 'Other',
      identifiedObject: 'Unidentifiable item',
      confidenceScore: 0,
      explanation: 'Insufficient visual detail to classify without guessing.',
      recyclability: 'Non-Recyclable',
      disposalMethod: 'Retake the photo with clear lighting and focus before sorting.',
      reuseSuggestions: ['Retake photo with the item centered against a plain background'],
      environmentalTips: ['Accurate classification prevents recycling stream contamination'],
    };
  }

  const cat =
    typeof raw.materialCategory === 'string' &&
    (ALLOWED_CATEGORIES as readonly string[]).includes(raw.materialCategory)
      ? raw.materialCategory
      : 'Other';

  const rec =
    typeof raw.recyclability === 'string' &&
    (ALLOWED_RECYCLABILITY as readonly string[]).includes(raw.recyclability)
      ? raw.recyclability
      : 'Non-Recyclable';

  const confNum = Number(raw.confidenceScore);
  const confidenceScore = Number.isFinite(confNum)
    ? Math.min(100, Math.max(0, Math.round(confNum)))
    : 50;

  const cleanList = (val: unknown, fallback: string) =>
    Array.isArray(val)
      ? val
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().slice(0, 240))
          .slice(0, 4)
      : [fallback];

  const reuseSuggestions = cleanList(
    raw.reuseSuggestions,
    'Evaluate whether the item can be repaired or repurposed before disposal.'
  );
  const environmentalTips = cleanList(
    raw.environmentalTips,
    'Rinse and dry recyclable containers to protect recovery quality.'
  );

  return {
    identifiable: true,
    materialCategory: cat,
    identifiedObject:
      typeof raw.identifiedObject === 'string' && raw.identifiedObject.trim()
        ? raw.identifiedObject.trim().slice(0, 140)
        : 'Identified waste item',
    confidenceScore,
    explanation:
      typeof raw.explanation === 'string' && raw.explanation.trim()
        ? raw.explanation.trim().slice(0, 800)
        : 'Material identified from visual surface characteristics.',
    recyclability: rec,
    disposalMethod:
      typeof raw.disposalMethod === 'string' && raw.disposalMethod.trim()
        ? raw.disposalMethod.trim().slice(0, 500)
        : 'Sort according to local municipal recycling guidelines.',
    reuseSuggestions:
      reuseSuggestions.length > 0
        ? reuseSuggestions
        : ['Check if the item can be safely reused before disposal.'],
    environmentalTips:
      environmentalTips.length > 0
        ? environmentalTips
        : ['Clean, dry sorting keeps municipal recycling streams high quality.'],
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ecotrack-ai' });
  });

  app.post('/api/scan-waste', async (req, res) => {
    try {
      // 1. Verify Firebase Auth ID token
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required. Please sign in to scan waste.' });
        return;
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken || !adminApp) {
        res.status(401).json({ error: 'Unable to verify authentication session.' });
        return;
      }

      try {
        await getAuth(adminApp).verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Your session expired. Please sign in again to continue.' });
        return;
      }

      // 2. Validate image payload
      const { imageBase64, mimeType } = (req.body ?? {}) as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP image.' });
        return;
      }

      if (typeof imageBase64 !== 'string' || imageBase64.length < 32) {
        res.status(400).json({ error: 'Missing or invalid image data.' });
        return;
      }

      const base64Clean = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      const approxBytes = Math.floor((base64Clean.length * 3) / 4);
      if (approxBytes > MAX_BASE64_BYTES) {
        res.status(413).json({ error: 'Image is too large (maximum 8 MB). Please choose a smaller photo.' });
        return;
      }

      // 3. Call Gemini Vision server-side
      const ai = getGenAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Clean,
              },
            },
            {
              text: 'Inspect this image carefully and classify the waste or recyclable material. If no waste or physical item is clearly visible or identifiable, set identifiable to false instead of guessing.',
            },
          ],
        },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiable: {
                type: Type.BOOLEAN,
                description: 'True only if a physical item/waste material is clearly visible and classifiable without guessing.',
              },
              unidentifiableReason: {
                type: Type.STRING,
                description: 'If identifiable is false, explain honestly why the image could not be classified.',
              },
              materialCategory: {
                type: Type.STRING,
                enum: [...ALLOWED_CATEGORIES],
                description: 'One of the 11 waste material categories.',
              },
              identifiedObject: {
                type: Type.STRING,
                description: 'Short, accurate name of the object shown (e.g., Clear PET water bottle).',
              },
              confidenceScore: {
                type: Type.INTEGER,
                description: 'Confidence score from 0 to 100.',
              },
              explanation: {
                type: Type.STRING,
                description: 'Factual explanation of the visual cues supporting this classification.',
              },
              recyclability: {
                type: Type.STRING,
                enum: [...ALLOWED_RECYCLABILITY],
                description: 'Recyclability classification.',
              },
              disposalMethod: {
                type: Type.STRING,
                description: 'Recommended step-by-step disposal or sorting instruction.',
              },
              reuseSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 practical reuse or upcycling suggestions.',
              },
              environmentalTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 concise environmental impact or contamination prevention tips.',
              },
            },
            required: [
              'identifiable',
              'materialCategory',
              'identifiedObject',
              'confidenceScore',
              'explanation',
              'recyclability',
              'disposalMethod',
              'reuseSuggestions',
              'environmentalTips',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Vision analysis returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const sanitized = sanitizeServerClassification(parsed);
      res.json(sanitized);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unexpected server error during classification.';
      if (msg.includes('GEMINI_API_KEY')) {
        res.status(503).json({
          error: 'Gemini API key is not configured in server secrets. Please set GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'Gemini API access was denied. Please verify your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error: 'AI scanner rate limit reached. Please wait a moment and try again.',
        });
        return;
      }
      console.error('Waste scan API error:', msg);
      res.status(500).json({ error: 'Unable to analyze this image right now. Please try again.' });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distDir, 'index.html')));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`EcoTrack AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EcoTrack AI server:', err);
  process.exit(1);
});
