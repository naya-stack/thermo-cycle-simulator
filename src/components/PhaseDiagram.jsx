import React from "react";

export default function PhaseDiagram({ cycleData }) {
  if (!cycleData || !cycleData.valid) return null;
  const { dome, states, performance } = cycleData;

  // SVG Canvas Dimensions
  const width = 560;
  const height = 400;
  const pad = { top: 28, right: 30, bottom: 48, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // Compute dynamic axis bounds from dome and cycle states
  const allH = [
    ...dome.map((d) => d.hf_kJ),
    ...dome.map((d) => d.hg_kJ),
    ...states.map((s) => s.h / 1000)
  ];
  const allP = [...dome.map((d) => d.P_bar), ...states.map((s) => s.P_Pa / 1e5)];

  const minH = Math.min(...allH) * 0.92;
  const maxH = Math.max(...allH) * 1.06;
  const minP = Math.max(0.1, Math.min(...allP) * 0.7);
  const maxP = Math.max(...allP) * 1.25;

  // Linear X (Enthalpy h), Logarithmic Y (Pressure log10 P - standard in thermodynamics!)
  const scaleX = (h) => pad.left + ((h - minH) / (maxH - minH)) * plotW;
  const scaleY = (p) => {
    const logMin = Math.log10(minP);
    const logMax = Math.log10(maxP);
    const logP = Math.log10(Math.max(minP, p));
    return pad.top + plotH - ((logP - logMin) / (logMax - logMin)) * plotH;
  };

  // Build Vapor-Liquid Dome Path (Liquid line up to Critical Point, then Vapor line down)
  const liquidPts = dome.map((d) => `${scaleX(d.hf_kJ)},${scaleY(d.P_bar)}`);
  const vaporPts = [...dome].reverse().map((d) => `${scaleX(d.hg_kJ)},${scaleY(d.P_bar)}`);
  const domePath = `M ${[...liquidPts, ...vaporPts].join(" L ")}`;

  // Build 4-State Cycle Polygon (1 -> 2 -> 3 -> 4 -> 1)
  const cyclePts = [...states, states[0]].map((s) => `${scaleX(s.h / 1000)},${scaleY(s.P_Pa / 1e5)}`);
  const cyclePath = `M ${cyclePts.join(" L ")}`;

  return (
    <div className="bg-slate-950 rounded-xl border border-slate-800 p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-100">Live Pressure–Enthalpy (log P–h) Phase Diagram</h3>
          <p className="text-xs text-slate-400">
            Solved via Peng-Robinson + Péneloux EOS • Flash Quality x₄ ={" "}
            <span className="text-amber-400 font-semibold">{performance.flash_quality_pct.toFixed(1)}%</span>
          </p>
        </div>
        <div className="flex gap-3 text-[11px]">
          <span className="flex items-center gap-1 text-cyan-400">
            <span className="w-3 h-0.5 bg-cyan-400 inline-block"></span> Saturation Dome
          </span>
          <span className="flex items-center gap-1 text-amber-400">
            <span className="w-3 h-0.5 bg-amber-400 inline-block"></span> Operating Cycle
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
        {/* Background Grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const y = pad.top + frac * plotH;
          const pVal = Math.pow(10, Math.log10(maxP) - frac * (Math.log10(maxP) - Math.log10(minP)));
          return (
            <g key={idx}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                {pVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const x = pad.left + frac * plotW;
          const hVal = minH + frac * (maxH - minH);
          return (
            <g key={idx}>
              <line x1={x} y1={pad.top} x2={x} y2={height - pad.bottom} stroke="#1e293b" strokeDasharray="3 3" />
              <text x={x} y={height - pad.bottom + 16} textAnchor="middle" fontSize="10" fill="#94a3b8">
                {hVal.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Region Labels */}
        <text x={pad.left + 15} y={pad.top + 45} fontSize="10" fill="#3b82f6" opacity="0.8">
          Compressed Liquid
        </text>
        <text x={pad.left + plotW * 0.42} y={height - pad.bottom - 25} fontSize="10" fill="#38bdf8" opacity="0.8">
          Two-Phase Mixture (Liquid + Vapor)
        </text>
        <text x={width - pad.right - 95} y={pad.top + 45} fontSize="10" fill="#f87171" opacity="0.8">
          Superheated Vapor
        </text>

        {/* Saturation Dome */}
        <path d={domePath} fill="rgba(6, 182, 212, 0.08)" stroke="#06b6d4" strokeWidth="2.2" />

        {/* Thermodynamic Cycle Loop */}
        <path d={cyclePath} fill="none" stroke="#f59e0b" strokeWidth="2.5" />

        {/* State Points 1, 2, 3, 4 */}
        {states.map((s) => {
          const cx = scaleX(s.h / 1000);
          const cy = scaleY(s.P_Pa / 1e5);
          return (
            <g key={s.id}>
              <circle cx={cx} cy={cy} r="5.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
              <text x={cx + 8} y={cy - 6} fontSize="11" fontWeight="bold" fill="#fef08a">
                {s.id}
              </text>
            </g>
          );
        })}

        {/* Axis Titles */}
        <text x={width / 2} y={height - 10} textAnchor="middle" fontSize="11" fill="#cbd5e1" fontWeight="600">
          Specific Enthalpy, h (kJ/kg)
        </text>
        <text
          x={16}
          y={height / 2}
          textAnchor="middle"
          fontSize="11"
          fill="#cbd5e1"
          fontWeight="600"
          transform={`rotate(-90, 16, ${height / 2})`}
        >
          Pressure, P (bar — log scale)
        </text>
      </svg>
    </div>
  );
}