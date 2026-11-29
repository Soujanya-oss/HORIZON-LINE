import { useCallback, useEffect, useMemo, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { FieldLogSection } from './components/FieldLogSection';
import {
  FIELD_PRESETS,
  type FieldPreset,
  HorizonViewfinder,
} from './components/HorizonViewfinder';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SolarCompassArc } from './components/SolarCompassArc';
import { type ActiveReading, SpokenReadingPanel } from './components/SpokenReadingPanel';
import { useDeviceSensors } from './hooks/useDeviceSensors';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSpeechGuide } from './hooks/useSpeechGuide';
import {
  type FieldLogEntry,
  loadFieldLog,
  removeFieldLogEntry,
  saveFieldLogEntry,
} from './lib/fieldLog';
import { generateOfflineHorizonReading } from './lib/offlineHorizon';
import { computeSolarContext } from './lib/solar';

function makeThumbnailDataUrl(sourceDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 192;
      canvas.height = 144;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.65));
    };
    img.onerror = () => resolve('');
    img.src = sourceDataUrl;
  });
}

export default function App() {
  const isOnline = useOnlineStatus();
  const {
    bearingDeg,
    setBearingDeg,
    pitchDeg,
    setPitchDeg,
    sensorActive,
    needsPermission,
    enableSensors,
    coords,
  } = useDeviceSensors(FIELD_PRESETS[0].bearingDeg, FIELD_PRESETS[0].pitchDeg);

  const { isSpeaking, isMuted, isSupported: ttsSupported, speak, stop, toggleMute } =
    useSpeechGuide();

  const [activePresetId, setActivePresetId] = useState<string | null>(FIELD_PRESETS[0].id);
  const [observerHeightM, setObserverHeightM] = useState<number>(2);
  const [now, setNow] = useState<Date>(() => new Date());
  const [forceOffline, setForceOffline] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCapturedDataUrl, setLastCapturedDataUrl] = useState<string | null>(null);
  const [reading, setReading] = useState<ActiveReading | null>(null);
  const [fieldLog, setFieldLog] = useState<FieldLogEntry[]>(() => loadFieldLog());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const solar = useMemo(
    () =>
      computeSolarContext({
        date: now,
        bearingDeg,
        pitchDeg,
        latitude: coords.latitude,
        longitude: coords.longitude,
        hasGps: coords.hasGps,
        elevationMeters: observerHeightM,
      }),
    [now, bearingDeg, pitchDeg, coords.latitude, coords.longitude, coords.hasGps, observerHeightM],
  );

  const runOfflineEngine = useCallback(
    async (imageDataUrl: string) => {
      const result = await generateOfflineHorizonReading(imageDataUrl, solar);
      const localTimeLabel = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });
      const id = `${Date.now()}`;
      const nextReading: ActiveReading = {
        id,
        text: result.text,
        wordCount: result.wordCount,
        sentenceCount: result.sentenceCount,
        source: 'offline',
        localTimeLabel,
        bearingDeg: solar.bearingDeg,
        cardinal: solar.cardinal,
        pitchDeg: solar.pitchDeg,
        horizonDistanceKm: solar.horizonDistanceKm,
      };
      setReading(nextReading);
      speak(result.text);

      const thumb = await makeThumbnailDataUrl(imageDataUrl);
      const updatedLog = saveFieldLogEntry({
        id,
        createdAt: new Date().toISOString(),
        localTimeLabel,
        bearingDeg: solar.bearingDeg,
        cardinal: solar.cardinal,
        pitchDeg: solar.pitchDeg,
        text: result.text,
        wordCount: result.wordCount,
        source: 'offline',
        thumbnailDataUrl: thumb,
        horizonDistanceKm: solar.horizonDistanceKm,
      });
      setFieldLog(updatedLog);
    },
    [solar, speak],
  );

  const handleCaptureAndRead = useCallback(
    async (imageDataUrl: string) => {
      setIsAnalyzing(true);
      setError(null);
      setLastCapturedDataUrl(imageDataUrl);

      const currentTime = new Date();
      const localTimeLabel = currentTime.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });

      if (!isOnline || forceOffline) {
        try {
          await runOfflineEngine(imageDataUrl);
        } finally {
          setIsAnalyzing(false);
        }
        return;
      }

      try {
        const res = await fetch('/api/horizon-guide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl,
            bearingDeg: solar.bearingDeg,
            cardinal: solar.cardinal,
            pitchDeg: solar.pitchDeg,
            localTime: localTimeLabel,
            sunAzimuthDeg: solar.sunAzimuthDeg,
            sunElevationDeg: solar.sunElevationDeg,
            horizonDistanceKm: solar.horizonDistanceKm,
          }),
        });

        const data = (await res.json()) as {
          text?: string;
          wordCount?: number;
          sentenceCount?: number;
          error?: string;
        };

        if (!res.ok || !data.text) {
          setError(
            data.error || 'Unable to reach the vision guide right now. You can use the Offline Field Engine.',
          );
          setIsAnalyzing(false);
          return;
        }

        const id = `${Date.now()}`;
        const nextReading: ActiveReading = {
          id,
          text: data.text,
          wordCount: data.wordCount ?? data.text.split(/\s+/).filter(Boolean).length,
          sentenceCount: data.sentenceCount ?? 3,
          source: 'gemini',
          localTimeLabel,
          bearingDeg: solar.bearingDeg,
          cardinal: solar.cardinal,
          pitchDeg: solar.pitchDeg,
          horizonDistanceKm: solar.horizonDistanceKm,
        };

        setReading(nextReading);
        speak(data.text);

        const thumb = await makeThumbnailDataUrl(imageDataUrl);
        const updatedLog = saveFieldLogEntry({
          id,
          createdAt: currentTime.toISOString(),
          localTimeLabel,
          bearingDeg: solar.bearingDeg,
          cardinal: solar.cardinal,
          pitchDeg: solar.pitchDeg,
          text: data.text,
          wordCount: nextReading.wordCount,
          source: 'gemini',
          thumbnailDataUrl: thumb,
          horizonDistanceKm: solar.horizonDistanceKm,
        });
        setFieldLog(updatedLog);
      } catch {
        // Network unreachable even though navigator.onLine was true: fall back to offline engine
        await runOfflineEngine(imageDataUrl);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [isOnline, forceOffline, solar, speak, runOfflineEngine],
  );

  const handleSelectPreset = (preset: FieldPreset) => {
    setActivePresetId(preset.id);
    setBearingDeg(preset.bearingDeg);
    setPitchDeg(preset.pitchDeg);
  };

  const handleRetryOffline = async () => {
    if (!lastCapturedDataUrl) return;
    setError(null);
    setIsAnalyzing(true);
    try {
      await runOfflineEngine(lastCapturedDataUrl);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteLog = (id: string) => {
    setFieldLog(removeFieldLogEntry(id));
  };

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#141817]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#141817]/10 bg-[#F6F5F0]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
          <a
            href="#field-view"
            className="font-serif text-xl font-semibold tracking-tight text-[#141817] whitespace-nowrap shrink-0"
          >
            Horizon Line
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#454D4A]">
            <a
              href="#field-view"
              className="hover:text-[#141817] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Field View
            </a>
            <a
              href="#solar-path"
              className="hover:text-[#141817] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Solar Path
            </a>
            <a
              href="#field-log"
              className="hover:text-[#141817] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Field Log
            </a>
            <a
              href="#offline-spec"
              className="hover:text-[#141817] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Field Method
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <a
              href="#field-log"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[#1E3A2F] px-4 py-2 text-xs font-semibold text-[#F6F5F0] transition-colors hover:bg-[#162C23] whitespace-nowrap shrink-0"
            >
              Field Log ({fieldLog.length})
            </a>
          </div>
        </div>
      </header>

      {/* Non-intrusive offline connectivity bar */}
      {!isOnline && (
        <div className="bg-[#C85A17] text-[#F6F5F0] px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2">
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Offline Mode — Local solar &amp; horizon engine active</span>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10 space-y-12">
        {/* Intro Title Row */}
        <section id="field-view" className="space-y-6">
          <div className="max-w-2xl">
            <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#141817] text-balance">
              Orient to the horizon, then put your phone away.
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#454D4A]">
              Three short spoken sentences in under 20 seconds — built for coastal headlands,
              mountain passes, and zero-signal trails.
            </p>
          </div>

          {/* Balanced 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <HorizonViewfinder
                bearingDeg={bearingDeg}
                pitchDeg={pitchDeg}
                onBearingChange={setBearingDeg}
                onPitchChange={setPitchDeg}
                sensorActive={sensorActive}
                needsPermission={needsPermission}
                onEnableSensors={enableSensors}
                onCaptureAndRead={handleCaptureAndRead}
                isAnalyzing={isAnalyzing}
                activePresetId={activePresetId}
                onSelectPreset={handleSelectPreset}
              />
            </div>

            <div className="lg:col-span-5 space-y-6">
              <SpokenReadingPanel
                reading={reading}
                isAnalyzing={isAnalyzing}
                error={error}
                solar={solar}
                isSpeaking={isSpeaking}
                isMuted={isMuted}
                ttsSupported={ttsSupported}
                onSpeak={speak}
                onStopSpeech={stop}
                onToggleMute={toggleMute}
                onRetryOffline={handleRetryOffline}
                onDismissError={() => setError(null)}
                forceOffline={forceOffline}
                onToggleForceOffline={() => setForceOffline((prev) => !prev)}
                isOnline={isOnline}
              />

              {/* Solar Compass Card */}
              <section
                id="solar-path"
                className="rounded-2xl border border-[#141817]/10 bg-white p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-4 border-b border-[#141817]/10 pb-3">
                  <h2 className="font-serif text-lg font-normal text-[#141817]">
                    Solar &amp; Horizon Geometry
                  </h2>
                  <div className="flex items-center gap-2 text-xs text-[#5A635E]">
                    <label htmlFor="vantage-height" className="whitespace-nowrap">
                      Vantage height
                    </label>
                    <select
                      id="vantage-height"
                      value={observerHeightM}
                      onChange={(e) => setObserverHeightM(Number(e.target.value))}
                      className="rounded-md border border-[#141817]/15 bg-[#F6F5F0] px-2 py-1 font-mono text-xs text-[#141817]"
                    >
                      <option value={2}>2 m (Ground)</option>
                      <option value={30}>30 m (Bluff)</option>
                      <option value={250}>250 m (Ridge)</option>
                      <option value={1200}>1200 m (Summit)</option>
                    </select>
                  </div>
                </div>

                <SolarCompassArc solar={solar} />
              </section>
            </div>
          </div>
        </section>

        {/* Offline Field Log */}
        <FieldLogSection entries={fieldLog} onReplay={speak} onDelete={handleDeleteLog} />

        {/* Quiet Field Method Reference */}
        <section id="offline-spec" className="pt-10 border-t border-[#141817]/10">
          <h2 className="font-serif text-2xl font-normal text-[#141817] mb-6">
            The 20-Second Field Method
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#141817]">
                01. Horizon &amp; Sky
              </h3>
              <p className="text-sm leading-relaxed text-[#454D4A]">
                Identifies the ridgeline, coastal boundary, or cloud deck directly ahead so you
                anchor your eyes to what is physically in front of you.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#141817]">
                02. Orientation &amp; Sun Path
              </h3>
              <p className="text-sm leading-relaxed text-[#454D4A]">
                Pairs your compass bearing and pitch with offline solar astronomy and geometric
                horizon distance without needing cell service.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#141817]">
                03. Screen Away Immediately
              </h3>
              <p className="text-sm leading-relaxed text-[#454D4A]">
                Delivers strictly three short spoken sentences under 55 words, then dims the display
                so you return attention to the landscape.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#141817]/10 mt-12">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-6 text-xs text-[#5A635E]">
          <span>Horizon Line · Offline-First Field Guide</span>
          <span>Designed to keep eyes on the world, not the glass.</span>
        </div>
      </footer>
    </div>
  );
}
