export interface SolarContext {
  bearingDeg: number;
  cardinal: string;
  cardinalFull: string;
  pitchDeg: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  relativeSunAngleDeg: number;
  relativeSunDescription: string;
  dayPhase: 'Daylight' | 'Golden Hour' | 'Twilight' | 'Night';
  horizonDistanceKm: number;
  sunriseAzimuthDeg: number;
  sunsetAzimuthDeg: number;
  latitude: number;
  longitude: number;
  hasGps: boolean;
}

const CARDINALS_SHORT = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

const CARDINALS_FULL = [
  'north',
  'north-northeast',
  'northeast',
  'east-northeast',
  'east',
  'east-southeast',
  'southeast',
  'south-southeast',
  'south',
  'south-southwest',
  'southwest',
  'west-southwest',
  'west',
  'west-northwest',
  'northwest',
  'north-northwest',
] as const;

export function normalizeBearing(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function bearingToCardinal(deg: number): { short: string; full: string } {
  const norm = normalizeBearing(deg);
  const idx = Math.round(norm / 22.5) % 16;
  return { short: CARDINALS_SHORT[idx], full: CARDINALS_FULL[idx] };
}

export function estimateObserverLocation(): { latitude: number; longitude: number } {
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  return {
    latitude: 38.0,
    longitude: Math.max(-180, Math.min(180, offsetHours * 15)),
  };
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function computeSolarPosition(
  date: Date,
  latitude: number,
  longitude: number,
): { azimuthDeg: number; elevationDeg: number; sunriseAzimuthDeg: number; sunsetAzimuthDeg: number } {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - startOfYear.getTime();
  const dayOfYear = Math.floor(diff / 86400000);

  const hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (hours - 12) / 24);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const tzOffsetMinutes = -date.getTimezoneOffset();
  const timeOffset = eqTime + 4 * longitude - tzOffsetMinutes;
  const trueSolarTime = ((hours * 60 + timeOffset) % 1440 + 1440) % 1440;
  const hourAngleDeg = trueSolarTime / 4 - 180;
  const ha = toRad(hourAngleDeg);
  const latRad = toRad(latitude);

  const cosZenith = Math.max(
    -1,
    Math.min(1, Math.sin(latRad) * Math.sin(decl) + Math.cos(latRad) * Math.cos(decl) * Math.cos(ha)),
  );
  const zenithRad = Math.acos(cosZenith);
  const elevationDeg = 90 - toDeg(zenithRad);

  const sinZenith = Math.sin(zenithRad);
  let azimuthDeg = 180;
  if (Math.abs(sinZenith) > 1e-5) {
    const cosAz = Math.max(
      -1,
      Math.min(
        1,
        (Math.sin(latRad) * cosZenith - Math.sin(decl)) / (Math.cos(latRad) * sinZenith),
      ),
    );
    const azRad = Math.acos(cosAz);
    azimuthDeg = hourAngleDeg > 0 ? (toDeg(azRad) + 180) % 360 : (540 - toDeg(azRad)) % 360;
  }

  // Approximate sunrise and sunset azimuths for current declination & latitude
  const cosRise = Math.max(-1, Math.min(1, Math.sin(decl) / Math.max(0.05, Math.cos(latRad))));
  const sunriseAzimuthDeg = Math.round(toDeg(Math.acos(cosRise)));
  const sunsetAzimuthDeg = Math.round(360 - sunriseAzimuthDeg);

  return {
    azimuthDeg: Math.round(azimuthDeg),
    elevationDeg: Math.round(elevationDeg * 10) / 10,
    sunriseAzimuthDeg,
    sunsetAzimuthDeg,
  };
}

export function describeRelativeSun(
  bearingDeg: number,
  sunAzimuthDeg: number,
  sunElevationDeg: number,
): { relativeAngle: number; description: string } {
  const diff = ((sunAzimuthDeg - bearingDeg + 540) % 360) - 180;

  if (sunElevationDeg < -6) {
    return {
      relativeAngle: diff,
      description: 'below the horizon in night sky',
    };
  }
  if (sunElevationDeg < 0) {
    return {
      relativeAngle: diff,
      description:
        Math.abs(diff) <= 45
          ? 'just beneath the horizon ahead'
          : diff > 0
            ? 'beneath the horizon to your right'
            : 'beneath the horizon to your left',
    };
  }
  if (sunElevationDeg > 60) {
    return {
      relativeAngle: diff,
      description: 'high overhead above your sightline',
    };
  }

  const heightWord = sunElevationDeg < 14 ? 'low' : sunElevationDeg < 35 ? 'mid-sky' : 'high';
  const abs = Math.abs(diff);

  if (abs <= 22) {
    return { relativeAngle: diff, description: `${heightWord} straight ahead` };
  }
  if (abs <= 68) {
    return {
      relativeAngle: diff,
      description: diff > 0 ? `${heightWord} ahead to your right` : `${heightWord} ahead to your left`,
    };
  }
  if (abs <= 115) {
    return {
      relativeAngle: diff,
      description: diff > 0 ? `${heightWord} off your right shoulder` : `${heightWord} off your left shoulder`,
    };
  }
  return {
    relativeAngle: diff,
    description: `${heightWord} behind you`,
  };
}

export function computeSolarContext(params: {
  date: Date;
  bearingDeg: number;
  pitchDeg: number;
  latitude: number;
  longitude: number;
  hasGps: boolean;
  elevationMeters?: number;
}): SolarContext {
  const bearingDeg = Math.round(normalizeBearing(params.bearingDeg));
  const { short, full } = bearingToCardinal(bearingDeg);
  const solar = computeSolarPosition(params.date, params.latitude, params.longitude);
  const rel = describeRelativeSun(bearingDeg, solar.azimuthDeg, solar.elevationDeg);

  let dayPhase: SolarContext['dayPhase'] = 'Daylight';
  if (solar.elevationDeg < -6) dayPhase = 'Night';
  else if (solar.elevationDeg < 0) dayPhase = 'Twilight';
  else if (solar.elevationDeg <= 12) dayPhase = 'Golden Hour';

  // Geometric distance to horizon from eye height + optional elevation, adjusted gently by pitch
  const effectiveHeight = Math.max(1.7, params.elevationMeters ?? 2.0);
  const baseHorizonKm = 3.57 * Math.sqrt(effectiveHeight);
  const horizonDistanceKm = Math.round(baseHorizonKm * 10) / 10;

  return {
    bearingDeg,
    cardinal: short,
    cardinalFull: full,
    pitchDeg: Math.round(params.pitchDeg),
    sunAzimuthDeg: solar.azimuthDeg,
    sunElevationDeg: solar.elevationDeg,
    relativeSunAngleDeg: Math.round(rel.relativeAngle),
    relativeSunDescription: rel.description,
    dayPhase,
    horizonDistanceKm,
    sunriseAzimuthDeg: solar.sunriseAzimuthDeg,
    sunsetAzimuthDeg: solar.sunsetAzimuthDeg,
    latitude: params.latitude,
    longitude: params.longitude,
    hasGps: params.hasGps,
  };
}
