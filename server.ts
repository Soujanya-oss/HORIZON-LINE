import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SYSTEM_INSTRUCTION = `You are Horizon Line, an offline-first outdoor field guide designed to get people off their screens in under 20 seconds.

Output Rules:
- Respond in strictly 3 short sentences (maximum 55 words total) optimized to be spoken aloud via Text-to-Speech.
- Sentence 1 (Horizon & Sky): Identify what is visible along the horizon line (terrain, skyline, cloud formations, or light conditions).
- Sentence 2 (Orientation & Sun/Sky Path): Connect their compass heading to the sun's path, wind direction, or approximate visible horizon distance.
- Sentence 3 (Off-Screen Prompt): Give one specific, calming instruction to look at something in the real world and put their phone away immediately.
- Never use markdown, bullet points, emojis, or greetings—plain spoken prose only.`;

function sanitizeSpokenProse(raw: string): string {
  const cleaned = raw
    .replace(/[*_`#>~]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const threeSentences = sentences.slice(0, 3).join(' ');
  const words = threeSentences.split(/\s+/).filter(Boolean);
  if (words.length <= 55) {
    return threeSentences;
  }

  // Trim cleanly back to last sentence boundary if over 55 words, or truncate gracefully
  const bounded = words.slice(0, 55).join(' ').replace(/[,;:\-]+$/, '');
  return /[.!?]$/.test(bounded) ? bounded : `${bounded}.`;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  promptText: string,
) {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'horizon-line' });
  });

  app.post('/api/horizon-guide', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured. Check your key in Settings > Secrets, or switch to Offline Field Engine.',
      });
      return;
    }

    const body = req.body as {
      imageDataUrl?: string;
      bearingDeg?: number;
      cardinal?: string;
      pitchDeg?: number;
      localTime?: string;
      sunAzimuthDeg?: number;
      sunElevationDeg?: number;
      horizonDistanceKm?: number;
    };

    if (!body?.imageDataUrl || typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ error: 'A horizon photo is required.' });
      return;
    }

    let mimeType = 'image/jpeg';
    let base64Data = body.imageDataUrl;
    const dataUrlMatch = body.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1];
      base64Data = dataUrlMatch[2];
    }

    const bearing = Number.isFinite(body.bearingDeg) ? Math.round(Number(body.bearingDeg)) : 270;
    const cardinal = typeof body.cardinal === 'string' && body.cardinal ? body.cardinal : 'W';
    const pitch = Number.isFinite(body.pitchDeg) ? Math.round(Number(body.pitchDeg)) : 0;
    const localTime =
      typeof body.localTime === 'string' && body.localTime
        ? body.localTime
        : new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const sunAz = Number.isFinite(body.sunAzimuthDeg) ? Math.round(Number(body.sunAzimuthDeg)) : null;
    const sunEl = Number.isFinite(body.sunElevationDeg) ? Math.round(Number(body.sunElevationDeg)) : null;
    const horizonKm = Number.isFinite(body.horizonDistanceKm)
      ? Number(body.horizonDistanceKm).toFixed(1)
      : '4.6';

    const promptLines = [
      `Compass bearing: ${bearing}° (${cardinal}).`,
      `Elevation/pitch angle: ${pitch > 0 ? `+${pitch}` : pitch}° relative to level.`,
      `Local time: ${localTime}.`,
      sunAz !== null && sunEl !== null
        ? `Computed sun position: azimuth ${sunAz}°, elevation ${sunEl}°. Approximate visible horizon distance: ${horizonKm} km.`
        : `Approximate visible horizon distance: ${horizonKm} km.`,
      'Provide the 3-sentence spoken field guide reading now (max 55 words total, plain prose only).',
    ];

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await generateWithRetry(ai, base64Data, mimeType, promptLines.join(' '));
      const rawText = (response.text ?? '').trim();

      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty reading. Try capturing again.' });
        return;
      }

      const prose = sanitizeSpokenProse(rawText);
      const wordCount = prose.split(/\s+/).filter(Boolean).length;
      const sentenceCount = prose
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean).length;

      res.json({
        text: prose,
        wordCount,
        sentenceCount,
        model: 'gemini-4-hydrogen',
        source: 'gemini',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze horizon photo.';
      const lower = message.toLowerCase();
      if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
        res.status(403).json({
          error:
            'Gemini API key permission denied or invalid. Please check your key in Settings > Secrets.',
        });
        return;
      }
      if (lower.includes('resource_exhausted') || lower.includes('429')) {
        res.status(429).json({
          error:
            'Gemini API rate limit reached. Wait a moment or switch to Offline Field Engine.',
        });
        return;
      }
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const disableHmrClientPlugin = isHmrDisabled
      ? [
          {
            name: 'disable-hmr-client-ws',
            transform(code: string, id: string) {
              if (!id.includes('vite/dist/client/client.mjs')) return null;
              const noopSocketExpr =
                '({ readyState: 1, OPEN: 1, addEventListener() {}, removeEventListener() {}, send() {}, close() {} })';
              return {
                code: code.replace(/new WebSocket\([^)]+\)/g, noopSocketExpr),
                map: null,
              };
            },
          },
        ]
      : [];

    const vite = await createViteServer({
      plugins: disableHmrClientPlugin,
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : true,
        ws: isHmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Horizon Line server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
