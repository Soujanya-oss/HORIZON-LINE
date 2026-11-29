import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#141817]/15 bg-white px-4 py-2 text-xs font-semibold text-[#141817] transition-colors hover:bg-[#EAE8E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C85A17] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Install Offline App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#141817]/15 bg-white px-4 py-2 text-xs font-semibold text-[#141817] transition-colors hover:bg-[#EAE8E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C85A17] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Install Offline
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1110]/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-[#141817]/10 bg-[#F6F5F0] p-6 shadow-xl">
              <h3 className="font-serif text-lg font-semibold text-[#141817]">
                Save Horizon Line Offline
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#454D4A]">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong> for zero-signal trail access.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1E3A2F] px-4 py-2.5 text-sm font-medium text-[#F6F5F0] transition-colors hover:bg-[#162C23]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
