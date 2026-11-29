import React from 'react';
import type { SolarContext } from '../lib/solar';

interface SolarCompassArcProps {
  solar: SolarContext;
}

export const SolarCompassArc: React.FC<SolarCompassArcProps> = ({ solar }) => {
  const cx = 110;
  const cy = 110;
  const radius = 84;

  const polarToXY = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const coneLeft = polarToXY(solar.bearingDeg - 26, radius - 4);
  const coneRight = polarToXY(solar.bearingDeg + 26, radius - 4);
  const sightTip = polarToXY(solar.bearingDeg, radius - 4);
  const sunPos = polarToXY(solar.sunAzimuthDeg, radius - 14);
  const sunrisePos = polarToXY(solar.sunriseAzimuthDeg, radius);
  const sunsetPos = polarToXY(solar.sunsetAzimuthDeg, radius);

  const isSunAbove = solar.sunElevationDeg >= 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg
        viewBox="0 0 220 220"
        className="h-44 w-44 shrink-0"
        role="img"
        aria-label={`Compass heading ${solar.bearingDeg} degrees ${solar.cardinal}, sun at ${solar.sunAzimuthDeg} degrees`}
      >
        {/* Outer compass ring */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#141817"
          strokeOpacity="0.14"
          strokeWidth="1.25"
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius - 26}
          fill="none"
          stroke="#141817"
          strokeOpacity="0.08"
          strokeDasharray="2 4"
          strokeWidth="1"
        />

        {/* Degree ticks */}
        {Array.from({ length: 24 }).map((_, idx) => {
          const deg = idx * 15;
          const isMajor = deg % 90 === 0;
          const p1 = polarToXY(deg, radius - (isMajor ? 9 : 4));
          const p2 = polarToXY(deg, radius);
          return (
            <line
              key={deg}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#141817"
              strokeOpacity={isMajor ? 0.55 : 0.2}
              strokeWidth={isMajor ? 1.5 : 1}
            />
          );
        })}

        {/* Cardinal labels */}
        <text x={cx} y={16} textAnchor="middle" className="fill-[#141817] font-mono text-[10px] font-medium">
          N
        </text>
        <text x={208} y={cy + 3} textAnchor="middle" className="fill-[#5A635E] font-mono text-[10px]">
          E
        </text>
        <text x={cx} y={211} textAnchor="middle" className="fill-[#5A635E] font-mono text-[10px]">
          S
        </text>
        <text x={12} y={cy + 3} textAnchor="middle" className="fill-[#5A635E] font-mono text-[10px]">
          W
        </text>

        {/* Sunrise / Sunset horizon markers */}
        <circle cx={sunrisePos.x} cy={sunrisePos.y} r="3" fill="#C85A17" fillOpacity="0.45" />
        <circle cx={sunsetPos.x} cy={sunsetPos.y} r="3" fill="#1E3A2F" fillOpacity="0.45" />

        {/* Field of view cone */}
        <path
          d={`M ${cx} ${cy} L ${coneLeft.x} ${coneLeft.y} A ${radius - 4} ${radius - 4} 0 0 1 ${coneRight.x} ${coneRight.y} Z`}
          fill="#1E3A2F"
          fillOpacity="0.14"
        />
        <line
          x1={cx}
          y1={cy}
          x2={sightTip.x}
          y2={sightTip.y}
          stroke="#1E3A2F"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Sun position ray */}
        <line
          x1={cx}
          y1={cy}
          x2={sunPos.x}
          y2={sunPos.y}
          stroke="#C85A17"
          strokeOpacity={isSunAbove ? 0.7 : 0.35}
          strokeWidth="1.25"
          strokeDasharray={isSunAbove ? undefined : '3 3'}
        />
        <circle
          cx={sunPos.x}
          cy={sunPos.y}
          r={isSunAbove ? 6.5 : 5}
          fill={isSunAbove ? '#C85A17' : '#F6F5F0'}
          stroke="#C85A17"
          strokeWidth="2"
        />

        {/* Observer center */}
        <circle cx={cx} cy={cy} r="4" fill="#141817" />
      </svg>

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm w-full">
        <div>
          <p className="text-xs text-[#5A635E]">Sightline</p>
          <p className="font-mono text-base font-medium text-[#141817] tabular-nums">
            {solar.bearingDeg}° {solar.cardinal}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#5A635E]">Sun Position</p>
          <p className="font-mono text-base font-medium text-[#141817] tabular-nums">
            {solar.sunAzimuthDeg}° · {solar.sunElevationDeg > 0 ? `+${solar.sunElevationDeg}` : solar.sunElevationDeg}°
          </p>
        </div>
        <div>
          <p className="text-xs text-[#5A635E]">Sky Phase</p>
          <p className="text-sm font-medium text-[#141817]">{solar.dayPhase}</p>
        </div>
        <div>
          <p className="text-xs text-[#5A635E]">Horizon Reach</p>
          <p className="font-mono text-sm font-medium text-[#141817] tabular-nums">
            ~{solar.horizonDistanceKm} km
          </p>
        </div>
        <div className="col-span-2 pt-1 border-t border-[#141817]/10">
          <p className="text-xs text-[#5A635E]">
            Sun relative to gaze: <span className="font-medium text-[#141817]">{solar.relativeSunDescription}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
