import React, { useEffect, useState } from 'react';
import { EyeOff, RotateCcw, Volume2, VolumeX, Play, Square } from 'lucide-react';
import type { SolarContext } from '../lib/solar';

export interface ActiveReading {
  id: string;
  text: string;
  wordCount: number;
  sentenceCount: number;
  source: 'gemini' | 'offline';
  localTimeLabel: string;
  bearingDeg: number;
  cardinal: string;
  pitchDeg: number;
  horizonDistanceKm: number;
}

interface SpokenReadingPanelProps {
  reading: ActiveReading | null;
  isAnalyzing: boolean;
  error: string | null;
  solar: SolarContext;
  isSpeaking: boolean;
  isMuted: boolean;
  ttsSupported: boolean;
  onSpeak: (text: string) => void;
  onStopSpeech: () => void;
  onToggleMute: () => void;
  onRetryOffline: () => void;
  onDismissError: () => void;
  forceOffline: boolean;
  onToggleForceOffline: () => void;
  isOnline: boolean;
}

export const SpokenReadingPanel: React.FC<SpokenReadingPanelProps> = ({
  reading,
  isAnalyzing,
  error,
  solar,
  isSpeaking,
  isMuted,
  ttsSupported,
  onSpeak,
  onStopSpeech,
  onToggleMute,
  onRetryOffline,
  onDismissError,
  forceOffline,
  onToggleForceOffline,
  isOnline,
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(20);
  const [screenAwayMode, setScreenAwayMode] = useState<boolean>(false);

  useEffect(() => {
    if (!reading) {
      setSecondsRemaining(20);
      setScreenAwayMode(false);
      return;
    }

    setSecondsRemaining(20);
    setScreenAwayMode(false);

    const timer = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [reading]);

  const sentences = reading
    ? reading.text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const offScreenSentence = sentences[2] ?? sentences[sentences.length - 1] ?? '';

  if (screenAwayMode && reading) {
    return (
      <div className="flex h-full min-h-[380px] flex-col justify-between rounded-2xl bg-[#141817] p-7 text-[#F6F5F0]">
        <div className="flex items-center justify-between text-xs text-[#F6F5F0]/60">
          <span>Screen Rest</span>
          <span className="font-mono tabular-nums">
            {reading.bearingDeg}° {reading.cardinal} · {reading.localTimeLabel}
          </span>
        </div>

        <div className="my-auto py-8">
          <p className="font-serif text-2xl sm:text-3xl leading-relaxed text-[#F6F5F0] text-balance">
            {offScreenSentence}
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#F6F5F0]/15 pt-5">
          {ttsSupported && (
            <button
              type="button"
              onClick={() => (isSpeaking ? onStopSpeech() : onSpeak(reading.text))}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F6F5F0]/20 px-4 py-2 text-xs font-medium text-[#F6F5F0] transition-colors hover:bg-[#F6F5F0]/10"
            >
              {isSpeaking ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Stop Audio
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Replay Aloud
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setScreenAwayMode(false)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F6F5F0] px-4 py-2 text-xs font-semibold text-[#141817] transition-colors hover:bg-[#EAE8E0]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Return to Guide
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-between gap-5 rounded-2xl border border-[#141817]/10 bg-white p-6">
      {/* Engine & Audio header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141817]/10 pb-4">
        <div className="flex items-center gap-2 text-xs text-[#5A635E]">
          <span>{!isOnline || forceOffline ? 'Offline Field Engine' : 'Vision + Solar Guide'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {solar.bearingDeg}° {solar.cardinal}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleForceOffline}
            className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              forceOffline || !isOnline
                ? 'border-[#C85A17]/40 bg-[#C85A17]/10 text-[#9B410B]'
                : 'border-[#141817]/12 bg-[#F6F5F0] text-[#454D4A] hover:text-[#141817]'
            }`}
          >
            {forceOffline ? 'Offline Mode On' : 'Use Offline Engine'}
          </button>

          {ttsSupported && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute spoken guide' : 'Mute spoken guide'}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#141817]/12 bg-[#F6F5F0] text-[#141817] transition-colors hover:bg-[#EAE8E0]"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-[#5A635E]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#1E3A2F]" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#C85A17]/30 bg-[#C85A17]/8 p-4 text-sm text-[#141817]"
        >
          <p className="font-medium text-[#9B410B]">{error}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRetryOffline}
              className="min-h-[36px] rounded-lg bg-[#1E3A2F] px-3.5 py-1.5 text-xs font-semibold text-[#F6F5F0] hover:bg-[#162C23]"
            >
              Run Offline Field Engine Instead
            </button>
            <button
              type="button"
              onClick={onDismissError}
              className="min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium text-[#5A635E] hover:text-[#141817]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Spoken Prose Output */}
      <div className="min-h-[190px] flex flex-col justify-center">
        {isAnalyzing ? (
          <div className="space-y-3 py-4">
            <div className="h-5 w-4/5 animate-pulse rounded bg-[#EAE8E0]" />
            <div className="h-5 w-full animate-pulse rounded bg-[#EAE8E0]" />
            <div className="h-5 w-3/4 animate-pulse rounded bg-[#EAE8E0]" />
            <p className="pt-2 text-xs text-[#5A635E]">
              Reading horizon contours and solar bearing...
            </p>
          </div>
        ) : reading ? (
          <div className="space-y-5">
            <p className="font-serif text-xl sm:text-[22px] leading-[1.55] text-[#141817]">
              {reading.text}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#5A635E]">
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span>{reading.sentenceCount} sentences</span>
                <span aria-hidden="true">·</span>
                <span>{reading.wordCount} / 55 words</span>
                <span aria-hidden="true">·</span>
                <span>{reading.source === 'gemini' ? 'Gemini Vision' : 'Offline Local'}</span>
              </div>

              {ttsSupported && (
                <button
                  type="button"
                  onClick={() => (isSpeaking ? onStopSpeech() : onSpeak(reading.text))}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#EAE8E0] px-3 py-1.5 text-xs font-semibold text-[#141817] transition-colors hover:bg-[#DFDDD3]"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Stop Voice
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Speak Aloud
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="py-4 space-y-3">
            <h2 className="font-serif text-2xl font-normal text-[#141817] text-balance">
              Point at the horizon, hear three calm sentences, and pocket your phone.
            </h2>
            <p className="text-sm leading-relaxed text-[#454D4A]">
              Horizon Line reads your sightline, pairs it with the sun&apos;s real path and horizon
              distance, and speaks a brief orientation aloud so you can look up in under 20 seconds.
            </p>
          </div>
        )}
      </div>

      {/* 20-Second Screen-Away Ritual Bar */}
      {reading ? (
        <div className="space-y-3 border-t border-[#141817]/10 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#454D4A]">
              {secondsRemaining > 0
                ? 'Look up from your screen'
                : '20-second window complete — pocket your phone'}
            </span>
            <span className="font-mono font-medium text-[#C85A17] tabular-nums">
              {secondsRemaining}s
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE8E0]">
            <div
              className="h-full w-full origin-left bg-[#C85A17] transition-transform duration-1000 ease-linear"
              style={{ transform: `scaleX(${secondsRemaining / 20})` }}
            />
          </div>

          <button
            type="button"
            onClick={() => setScreenAwayMode(true)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#141817]/15 bg-[#F6F5F0] px-4 py-2.5 text-sm font-semibold text-[#141817] transition-colors hover:bg-[#EAE8E0]"
          >
            <EyeOff className="h-4 w-4 text-[#1E3A2F]" aria-hidden="true" />
            Dim Screen &amp; Look Up
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 border-t border-[#141817]/10 pt-4 text-xs">
          <div>
            <span className="block text-[#5A635E]">Sun Azimuth</span>
            <span className="font-mono text-sm font-medium text-[#141817] tabular-nums">
              {solar.sunAzimuthDeg}°
            </span>
          </div>
          <div>
            <span className="block text-[#5A635E]">Sun Elevation</span>
            <span className="font-mono text-sm font-medium text-[#141817] tabular-nums">
              {solar.sunElevationDeg > 0 ? `+${solar.sunElevationDeg}` : solar.sunElevationDeg}°
            </span>
          </div>
          <div>
            <span className="block text-[#5A635E]">Horizon Reach</span>
            <span className="font-mono text-sm font-medium text-[#141817] tabular-nums">
              ~{solar.horizonDistanceKm} km
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
