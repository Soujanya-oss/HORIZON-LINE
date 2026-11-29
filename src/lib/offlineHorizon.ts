import type { SolarContext } from './solar';

export interface OfflineReadingResult {
  text: string;
  wordCount: number;
  sentenceCount: number;
  source: 'offline';
}

interface ImageTelemetry {
  skyWarmth: number;
  skyBrightness: number;
  cloudTexture: number;
  horizonRelief: number;
  groundCoolness: number;
  brightSide: 'left' | 'right' | 'center';
}

async function analyzeImagePixels(imageDataUrl: string): Promise<ImageTelemetry> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = 96;
      const h = 72;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          skyWarmth: 0,
          skyBrightness: 0.55,
          cloudTexture: 0.2,
          horizonRelief: 0.2,
          groundCoolness: 0.1,
          brightSide: 'center',
        });
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);

      let skyR = 0;
      let skyG = 0;
      let skyB = 0;
      let skyCount = 0;
      let skyLumSq = 0;
      let skyLumSum = 0;
      let leftLum = 0;
      let rightLum = 0;
      let midLum = 0;

      const skyEndRow = Math.floor(h * 0.42);
      for (let y = 0; y < skyEndRow; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          skyR += r;
          skyG += g;
          skyB += b;
          skyLumSum += lum;
          skyLumSq += lum * lum;
          skyCount++;
          if (x < w / 3) leftLum += lum;
          else if (x > (2 * w) / 3) rightLum += lum;
          else midLum += lum;
        }
      }

      const skyMeanR = skyR / Math.max(1, skyCount);
      const skyMeanB = skyB / Math.max(1, skyCount);
      const skyBrightness = skyLumSum / Math.max(1, skyCount);
      const skyVariance = Math.max(0, skyLumSq / Math.max(1, skyCount) - skyBrightness * skyBrightness);

      // Horizon band relief (row-to-row contrast along middle band)
      const hStart = Math.floor(h * 0.36);
      const hEnd = Math.floor(h * 0.62);
      let edgeSum = 0;
      let edgeCount = 0;
      for (let y = hStart; y < hEnd - 1; y++) {
        for (let x = 0; x < w; x++) {
          const i1 = (y * w + x) * 4;
          const i2 = ((y + 1) * w + x) * 4;
          const l1 = (0.299 * data[i1] + 0.587 * data[i1 + 1] + 0.114 * data[i1 + 2]) / 255;
          const l2 = (0.299 * data[i2] + 0.587 * data[i2 + 1] + 0.114 * data[i2 + 2]) / 255;
          edgeSum += Math.abs(l1 - l2);
          edgeCount++;
        }
      }

      // Ground / lower third color bias
      let gB = 0;
      let gR = 0;
      let gCount = 0;
      for (let y = Math.floor(h * 0.65); y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          gR += data[i] / 255;
          gB += data[i + 2] / 255;
          gCount++;
        }
      }

      let brightSide: 'left' | 'right' | 'center' = 'center';
      if (leftLum > rightLum * 1.12 && leftLum > midLum * 1.08) brightSide = 'left';
      else if (rightLum > leftLum * 1.12 && rightLum > midLum * 1.08) brightSide = 'right';

      resolve({
        skyWarmth: skyMeanR - skyMeanB,
        skyBrightness,
        cloudTexture: Math.sqrt(skyVariance),
        horizonRelief: edgeSum / Math.max(1, edgeCount),
        groundCoolness: (gB - gR) / Math.max(1, gCount),
        brightSide,
      });
    };
    img.onerror = () => {
      resolve({
        skyWarmth: 0,
        skyBrightness: 0.55,
        cloudTexture: 0.2,
        horizonRelief: 0.2,
        groundCoolness: 0.1,
        brightSide: 'center',
      });
    };
    img.src = imageDataUrl;
  });
}

export async function generateOfflineHorizonReading(
  imageDataUrl: string,
  solar: SolarContext,
): Promise<OfflineReadingResult> {
  const telemetry = await analyzeImagePixels(imageDataUrl);

  // Sentence 1: Horizon & Sky
  let skyDesc = 'pale daylight sky';
  if (telemetry.skyBrightness < 0.22) {
    skyDesc = 'deepening twilight sky';
  } else if (telemetry.skyWarmth > 0.1) {
    skyDesc = 'warm golden-lit clouds';
  } else if (telemetry.cloudTexture > 0.14) {
    skyDesc = 'layered clouds and soft light';
  } else if (telemetry.skyBrightness > 0.68) {
    skyDesc = 'bright open sky';
  }

  let terrainDesc = 'a steady distant horizon line';
  if (telemetry.horizonRelief > 0.085) {
    terrainDesc = 'a ridged treeline and uneven high horizon';
  } else if (telemetry.groundCoolness > 0.04) {
    terrainDesc = 'a level open water horizon';
  } else if (solar.pitchDeg > 8) {
    terrainDesc = 'upper slopes rising into the sky';
  } else if (solar.pitchDeg < -8) {
    terrainDesc = 'broad terrain falling toward the far edge';
  }

  const sentence1 = `Ahead along ${terrainDesc}, ${skyDesc} frames your ${telemetry.brightSide === 'center' ? 'center view' : `${telemetry.brightSide} horizon`}.`;

  // Sentence 2: Orientation & Sun/Sky Path
  const sentence2 = `Facing ${solar.cardinalFull} at ${solar.bearingDeg} degrees, the sun sits ${solar.relativeSunDescription} with roughly ${solar.horizonDistanceKm} kilometers to the geometric horizon.`;

  // Sentence 3: Off-Screen Prompt
  let anchorFeature = 'the farthest contour along the skyline';
  if (telemetry.skyWarmth > 0.1) {
    anchorFeature = 'the warmest band of color just above the horizon';
  } else if (telemetry.cloudTexture > 0.14) {
    anchorFeature = 'the slowest-drifting cloud edge in front of you';
  } else if (telemetry.horizonRelief > 0.085) {
    anchorFeature = 'the furthest ridge line where earth meets sky';
  }

  const sentence3 = `Set your phone away now and let your eyes rest on ${anchorFeature}.`;

  const text = `${sentence1} ${sentence2} ${sentence3}`;
  const words = text.split(/\s+/).filter(Boolean);

  return {
    text,
    wordCount: words.length,
    sentenceCount: 3,
    source: 'offline',
  };
}
