import React from 'react';
import { Compass, Play, Trash2 } from 'lucide-react';
import type { FieldLogEntry } from '../lib/fieldLog';

interface FieldLogSectionProps {
  entries: FieldLogEntry[];
  onReplay: (text: string) => void;
  onDelete: (id: string) => void;
}

export const FieldLogSection: React.FC<FieldLogSectionProps> = ({
  entries,
  onReplay,
  onDelete,
}) => {
  return (
    <section id="field-log" className="pt-10 border-t border-[#141817]/10">
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
        <div>
          <h2 className="font-serif text-2xl font-normal text-[#141817]">
            Offline Field Log
          </h2>
          <p className="mt-1 text-sm text-[#5A635E]">
            Saved locally on this device for zero-signal review.
          </p>
        </div>
        <span className="font-mono text-xs text-[#5A635E] tabular-nums">
          {entries.length} {entries.length === 1 ? 'reading' : 'readings'} stored
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#141817]/10 bg-white/70 px-6 py-8 text-center">
          <p className="text-sm text-[#5A635E]">
            No horizon readings saved yet. Capture a horizon view above to log your first reading offline.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#141817]/10 rounded-2xl border border-[#141817]/10 bg-white">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 sm:p-5"
            >
              {entry.thumbnailDataUrl ? (
                <img
                  src={entry.thumbnailDataUrl}
                  alt={`Horizon facing ${entry.cardinal}`}
                  referrerPolicy="no-referrer"
                  className="h-16 w-24 shrink-0 rounded-lg object-cover border border-[#141817]/10"
                />
              ) : (
                <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-[#EAE8E0] text-[#5A635E]">
                  <Compass className="h-5 w-5" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A635E] font-mono tabular-nums">
                  <span className="font-medium text-[#141817]">
                    {entry.bearingDeg}° {entry.cardinal}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Pitch {entry.pitchDeg > 0 ? `+${entry.pitchDeg}` : entry.pitchDeg}°</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.localTimeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.source === 'gemini' ? 'Gemini' : 'Offline'}</span>
                </div>
                <p className="font-serif text-base leading-relaxed text-[#141817]">
                  {entry.text}
                </p>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => onReplay(entry.text)}
                  aria-label="Replay reading aloud"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#141817]/12 bg-[#F6F5F0] text-[#141817] transition-colors hover:bg-[#EAE8E0]"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  aria-label="Delete reading"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#141817]/12 bg-[#F6F5F0] text-[#5A635E] transition-colors hover:bg-[#EAE8E0] hover:text-[#9B410B]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
