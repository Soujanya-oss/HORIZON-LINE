import React, { useEffect, useRef, useState } from 'react';
import { Camera, Compass, Upload, VideoOff } from 'lucide-react';
import { bearingToCardinal } from '../lib/solar';

export interface FieldPreset {
  id: string;
  label: string;
  imageUrl: string;
  bearingDeg: number;
  pitchDeg: number;
  timeLabel: string;
}

export const FIELD_PRESETS: FieldPreset[] = [
  {
    id: 'coastal-dusk',
    label: 'Pacific Coast',
    imageUrl: '/src/assets/images/horizon_coastal_dusk_1795965932611.jpg',
    bearingDeg: 268,
    pitchDeg: 0,
    timeLabel: '5:18 PM',
  },
  {
    id: 'alpine-ridge',
    label: 'Alpine Ridge',
    imageUrl: '/src/assets/images/horizon_alpine_ridge_1795965933126.jpg',
    bearingDeg: 112,
    pitchDeg: 4,
    timeLabel: '7:42 AM',
  },
  {
    id: 'high-desert',
    label: 'High Desert',
    imageUrl: '/src/assets/images/horizon_high_desert_1795965933912.jpg',
    bearingDeg: 224,
    pitchDeg: 1,
    timeLabel: '4:05 PM',
  },
];

interface HorizonViewfinderProps {
  bearingDeg: number;
  pitchDeg: number;
  onBearingChange: (deg: number) => void;
  onPitchChange: (deg: number) => void;
  sensorActive: boolean;
  needsPermission: boolean;
  onEnableSensors: () => void;
  onCaptureAndRead: (imageDataUrl: string) => void;
  isAnalyzing: boolean;
  activePresetId: string | null;
  onSelectPreset: (preset: FieldPreset) => void;
}

export const HorizonViewfinder: React.FC<HorizonViewfinderProps> = ({
  bearingDeg,
  pitchDeg,
  onBearingChange,
  onPitchChange,
  sensorActive,
  needsPermission,
  onEnableSensors,
  onCaptureAndRead,
  isAnalyzing,
  activePresetId,
  onSelectPreset,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'camera' | 'image'>('image');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>(FIELD_PRESETS[0].imageUrl);

  const cardinal = bearingToCardinal(bearingDeg);

  useEffect(() => {
    if (mode !== 'camera') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is unavailable in this browser. Choose a scene or upload a photo.');
      setMode('image');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera access was not granted. Use a sample horizon or upload a photo.');
          setMode('image');
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [mode]);

  const handlePresetClick = (preset: FieldPreset) => {
    setMode('image');
    setCameraError(null);
    setSelectedImageUrl(preset.imageUrl);
    onSelectPreset(preset);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMode('image');
        setCameraError(null);
        setSelectedImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const captureDataUrl = async (): Promise<string> => {
    const maxW = 960;
    const canvas = document.createElement('canvas');

    if (mode === 'camera' && videoRef.current && videoRef.current.videoWidth > 0) {
      const vw = videoRef.current.videoWidth;
      const vh = videoRef.current.videoHeight;
      const scale = Math.min(1, maxW / vw);
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.84);
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const scale = Math.min(1, maxW / img.naturalWidth);
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Could not read the selected horizon image.'));
      img.src = selectedImageUrl;
    });
  };

  const handleShutter = async () => {
    try {
      const dataUrl = await captureDataUrl();
      onCaptureAndRead(dataUrl);
    } catch {
      setCameraError('Could not process this image frame. Try uploading a JPEG or PNG photo.');
    }
  };

  // Shift reticle line smoothly with pitch angle (-30..+30 deg mapped to +-18% vertical offset)
  const reticleOffsetPercent = Math.max(-18, Math.min(18, pitchDeg * 0.6));

  return (
    <div className="flex flex-col gap-5">
      {/* Input source switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#EAE8E0] p-1">
          <button
            type="button"
            onClick={() => setMode('camera')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'camera'
                ? 'bg-white text-[#141817] shadow-sm'
                : 'text-[#454D4A] hover:text-[#141817]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Live Camera
          </button>
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'image'
                ? 'bg-white text-[#141817] shadow-sm'
                : 'text-[#454D4A] hover:text-[#141817]'
            }`}
          >
            Field Scenes
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Upload horizon photo"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#141817]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141817] transition-colors hover:bg-[#EAE8E0] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Photo
          </button>
        </div>
      </div>

      {/* Optical Horizon Viewfinder */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#0D1110] border border-[#141817]/15">
        {mode === 'camera' ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={selectedImageUrl}
            alt="Horizon viewfinder scene"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        )}

        {/* Measured optical scrims for daylight legibility */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/70" />

        {/* Top compass bearing readout */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3 text-white">
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className="font-medium tracking-wide">{bearingDeg}° {cardinal.short}</span>
            <span aria-hidden="true" className="text-white/40">·</span>
            <span className="text-white/80">
              Pitch {pitchDeg > 0 ? `+${pitchDeg}` : pitchDeg}°
            </span>
          </div>
          <span className="font-mono text-xs text-white/80 tabular-nums">
            {sensorActive ? 'Compass live' : 'Manual dial'}
          </span>
        </div>

        {/* Center Horizon Reticle */}
        <div
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center transition-transform duration-150"
          style={{
            top: '50%',
            transform: `translateY(${reticleOffsetPercent * 2.5}px)`,
          }}
        >
          <div className="flex w-full items-center px-6">
            <div className="h-px flex-1 bg-white/45" />
            <div className="mx-3 h-3 w-3 rounded-full border border-white/80 bg-[#C85A17]/60" />
            <div className="h-px flex-1 bg-white/45" />
          </div>
        </div>

        {/* Bottom viewfinder scene label & quick camera fallback notice */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-4 py-3 text-white">
          <span className="text-xs text-white/85 truncate">
            {cameraError ? (
              <span className="inline-flex items-center gap-1.5">
                <VideoOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {cameraError}
              </span>
            ) : mode === 'camera' ? (
              'Align center line with the distant horizon'
            ) : (
              'Sample horizon ready — adjust bearing or pitch below'
            )}
          </span>
        </div>
      </div>

      {/* Field Scene Preset Strip */}
      <div className="grid grid-cols-3 gap-2">
        {FIELD_PRESETS.map((preset) => {
          const isActive = mode === 'image' && activePresetId === preset.id && selectedImageUrl === preset.imageUrl;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors ${
                isActive
                  ? 'border-[#1E3A2F] bg-[#1E3A2F] text-[#F6F5F0]'
                  : 'border-[#141817]/12 bg-white text-[#141817] hover:bg-[#EAE8E0]'
              }`}
            >
              <span className="block text-xs font-semibold truncate">{preset.label}</span>
              <span
                className={`block font-mono text-[11px] tabular-nums ${
                  isActive ? 'text-[#F6F5F0]/80' : 'text-[#5A635E]'
                }`}
              >
                {preset.bearingDeg}° · {preset.timeLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Manual / Sensor Bearing & Pitch Calibration */}
      <div className="rounded-2xl border border-[#141817]/10 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#1E3A2F]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#141817]">Orientation &amp; Pitch</span>
          </div>

          <button
            type="button"
            onClick={onEnableSensors}
            className="min-h-[36px] rounded-lg border border-[#141817]/12 bg-[#F6F5F0] px-3 py-1.5 text-xs font-medium text-[#141817] transition-colors hover:bg-[#EAE8E0] whitespace-nowrap shrink-0"
          >
            {sensorActive
              ? 'Sensors Active'
              : needsPermission
                ? 'Enable Compass & GPS'
                : 'Sync Device Sensors'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="bearing-slider" className="font-medium text-[#454D4A]">
                Compass Bearing
              </label>
              <span className="font-mono font-medium text-[#141817] tabular-nums">
                {bearingDeg}° {cardinal.short}
              </span>
            </div>
            <input
              id="bearing-slider"
              type="range"
              min={0}
              max={359}
              value={bearingDeg}
              onChange={(e) => onBearingChange(Number(e.target.value))}
              className="w-full accent-[#1E3A2F] cursor-pointer"
            />
            <div className="mt-1.5 flex items-center justify-between gap-1">
              {[
                { label: 'N', deg: 0 },
                { label: 'E', deg: 90 },
                { label: 'S', deg: 180 },
                { label: 'W', deg: 270 },
              ].map((dir) => (
                <button
                  key={dir.label}
                  type="button"
                  onClick={() => onBearingChange(dir.deg)}
                  className="flex-1 min-h-[32px] rounded-md border border-[#141817]/10 bg-[#F6F5F0] font-mono text-[11px] font-medium text-[#141817] hover:bg-[#EAE8E0]"
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="pitch-slider" className="font-medium text-[#454D4A]">
                Elevation / Pitch Angle
              </label>
              <span className="font-mono font-medium text-[#141817] tabular-nums">
                {pitchDeg > 0 ? `+${pitchDeg}` : pitchDeg}°
              </span>
            </div>
            <input
              id="pitch-slider"
              type="range"
              min={-30}
              max={30}
              value={pitchDeg}
              onChange={(e) => onPitchChange(Number(e.target.value))}
              className="w-full accent-[#C85A17] cursor-pointer"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5A635E]">
              <span>-30° Down</span>
              <button
                type="button"
                onClick={() => onPitchChange(0)}
                className="font-medium text-[#141817] underline-offset-2 hover:underline"
              >
                Level 0°
              </button>
              <span>+30° Up</span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Thumb-Zone CTA */}
      <button
        type="button"
        onClick={handleShutter}
        disabled={isAnalyzing}
        className="w-full min-h-[52px] rounded-2xl bg-[#1E3A2F] px-6 py-3.5 text-base font-semibold text-[#F6F5F0] shadow-sm transition-transform active:scale-[0.99] hover:bg-[#162C23] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C85A17]"
      >
        {isAnalyzing ? 'Reading Horizon...' : 'Read Horizon'}
      </button>
    </div>
  );
};
