import { useCallback, useEffect, useState } from 'react';
import { estimateObserverLocation, normalizeBearing } from '../lib/solar';

interface DeviceOrientationEventWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function useDeviceSensors(initialBearing = 264, initialPitch = 2) {
  const [bearingDeg, setBearingDeg] = useState<number>(initialBearing);
  const [pitchDeg, setPitchDeg] = useState<number>(initialPitch);
  const [sensorActive, setSensorActive] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; hasGps: boolean }>(
    () => ({
      ...estimateObserverLocation(),
      hasGps: false,
    }),
  );

  useEffect(() => {
    const DOE = window.DeviceOrientationEvent as unknown as
      | DeviceOrientationConstructorWithPermission
      | undefined;
    if (DOE && typeof DOE.requestPermission === 'function') {
      setNeedsPermission(true);
    }
  }, []);

  const attachOrientationListener = useCallback(() => {
    const handler = (event: DeviceOrientationEvent) => {
      const ev = event as DeviceOrientationEventWithCompass;
      if (typeof ev.webkitCompassHeading === 'number' && Number.isFinite(ev.webkitCompassHeading)) {
        setBearingDeg(Math.round(normalizeBearing(ev.webkitCompassHeading)));
        setSensorActive(true);
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setBearingDeg(Math.round(normalizeBearing(360 - ev.alpha)));
        setSensorActive(true);
      }

      if (typeof ev.beta === 'number' && Number.isFinite(ev.beta)) {
        // When held upright looking toward horizon, beta is ~90 deg
        const pitch = Math.max(-45, Math.min(45, Math.round(ev.beta - 90)));
        setPitchDeg(pitch);
      }
    };

    window.addEventListener('deviceorientation', handler, true);
    return () => window.removeEventListener('deviceorientation', handler, true);
  }, []);

  const enableSensors = useCallback(async () => {
    const DOE = window.DeviceOrientationEvent as unknown as
      | DeviceOrientationConstructorWithPermission
      | undefined;

    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
          setSensorActive(true);
        }
      } catch {
        // Keep manual controls available if sensor permission is declined
      }
    } else {
      setSensorActive(true);
    }

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            hasGps: true,
          });
        },
        () => {
          // Graceful timezone fallback remains active
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 },
      );
    }
  }, []);

  useEffect(() => {
    if (!sensorActive) return;
    return attachOrientationListener();
  }, [sensorActive, attachOrientationListener]);

  return {
    bearingDeg,
    setBearingDeg,
    pitchDeg,
    setPitchDeg,
    sensorActive,
    needsPermission,
    enableSensors,
    coords,
  };
}
