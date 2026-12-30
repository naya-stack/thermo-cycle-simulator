import React, { useState, useMemo } from "react";
import { VaporCompressionCycleEngine } from "./engine/CycleEngine";
import Cycle3DView from "./components/Cycle3DView";
import PhaseDiagram from "./components/PhaseDiagram";
import ValidationTab from "./components/ValidationTab";

export default function App() {
  const [activeTab, setActiveTab] = useState("SIMULATOR"); // "SIMULATOR" | "VALIDATION"
  const [fluid, setFluid] = useState("R134A");
  const [params, setParams] = useState({
    T_evap_C: -10,
    T_cond_C: 42,
    superheat_K: 5.0,
    subcool_K: 3.0,
    eta_comp: 0.80,
    mass_flow_kgs: 0.08,
    T_ambient_C: 25
  });

  const cycleData = useMemo(() => {
    const engine = new VaporCompressionCycleEngine(fluid);
    return engine.solveCycle(params);
  }, [fluid, params]);

  const updateParam = (key, value) => {
    setParams((prev) => ({ ...prev, [key]: Number(value) }));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Top Navigation Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-20 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-white">
            PR-Péneloux Real-Fluid Vapor-Compression & Phase-Equilibrium Simulator
          </h1>
          <p className="text-xs text-slate-400">
            First-Principles Cubic EOS • Fugacity Solver • Departure Functions • 2nd-Law Exergy Audit
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setActiveTab("SIMULATOR")}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === "SIMULATOR"
                ? "bg-cyan-600 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            3D Cycle & Live Phase Simulator
          </button>
          <button
            onClick={() => setActiveTab("VALIDATION")}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === "VALIDATION"
                ? "bg-cyan-600 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Model Validation & Error Diagnostics
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto p-6">
        {activeTab === "VALIDATION" ? (
          <ValidationTab />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: Interactive Engineering Controls (4 cols) */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">Operating Parameters</h2>
                  <select
                    value={fluid}
                    onChange={(e) => setFluid(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-xs rounded px-2.5 py-1 text-cyan-400 font-semibold"
                  >
                    <option value="R134A">R-134a (Refrigerant)</option>
                    <option value="PROPANE">Propane (R-290)</option>
                    <option value="CO2">CO₂ (Transcritical/Subcritical)</option>
                    <option value="WATER">Water (Steam Heat Pump)</option>
                  </select>
                </div>

                {/* Sliders */}
                {[
                  { key: "T_evap_C", label: "Evaporator Temp (T_evap)", min: -30, max: 25, step: 1, unit: "°C" },
                  { key: "T_cond_C", label: "Condenser Temp (T_cond)", min: 25, max: 85, step: 1, unit: "°C" },
                  { key: "superheat_K", label: "Compressor Suction Superheat", min: 0, max: 20, step: 0.5, unit: "K" },
                  { key: "subcool_K", label: "Condenser Exit Subcooling", min: 0, max: 15, step: 0.5, unit: "K" },
                  { key: "eta_comp", label: "Compressor Isentropic Eff (η_s)", min: 0.5, max: 1.0, step: 0.02, unit: "" },
                  { key: "mass_flow_kgs", label: "Mass Flow Rate (ṁ)", min: 0.01, max: 0.25, step: 0.01, unit: "kg/s" }
                ].map((ctrl) => (
                  <div key={ctrl.key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">{ctrl.label}</span>
                      <span className="font-mono font-bold text-cyan-400">
                        {params[ctrl.key]} {ctrl.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={params[ctrl.key]}
                      onChange={(e) => updateParam(ctrl.key, e.target.value)}
                      className="w-full accent-cyan-500"
                    />
                  </div>
                ))}
              </div>

              {/* First & Second Law Performance Telemetry */}
              {cycleData.valid && (
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
                  <h2 className="text-sm font-bold text-white">1st & 2nd Law Performance</h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      <div className="text-slate-400">Actual COP</div>
                      <div className="text-xl font-bold text-emerald-400">
                        {cycleData.performance.COP_actual.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Carnot Max: {cycleData.performance.COP_carnot.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      <div className="text-slate-400">2nd Law Efficiency</div>
                      <div className="text-xl font-bold text-cyan-400">
                        {cycleData.performance.second_law_eff_pct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Pressure Ratio: {cycleData.performance.pressure_ratio.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Exergy Destruction Breakdown Bars */}

                  {/* Evaporator Nucleate Boiling (Young-Laplace) Telemetry */}
                  <div className="pt-2 border-t border-slate-800 text-xs">
                    <div className="font-semibold text-cyan-400 mb-1">
                      Evaporator Nucleate Boiling (Young-Laplace)
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 flex justify-between items-center">
                      <div>
                        <div className="text-slate-400 text-[11px]">Capillary Overpressure (2σ/r)</div>
                        <div className="font-mono text-slate-200 font-semibold">
                          +{cycleData.nucleateBoiling.laplace_dP_kPa.toFixed(2)} kPa
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-400 text-[11px]">Req. Wall Superheat</div>
                        <div className="font-mono text-amber-400 font-bold">
                          +{cycleData.nucleateBoiling.wallSuperheat_K.toFixed(2)} K
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="pt-2 border-t border-slate-800">
                    <div className="text-xs font-semibold text-amber-400 mb-2">
                      Component Exergy Destruction (Total: {(cycleData.exergyDestruction.total_W / 1000).toFixed(2)} kW)
                    </div>
                    {[
                      { name: "Throttling Valve (Irreversible Flash)", val: cycleData.exergyDestruction.throttlingValve_W, color: "bg-amber-500" },
                      { name: "Compressor (Non-Isentropic)", val: cycleData.exergyDestruction.compressor_W, color: "bg-rose-500" },
                      { name: "Condenser Heat Transfer", val: cycleData.exergyDestruction.condenser_W, color: "bg-purple-500" },
                      { name: "Evaporator Heat Transfer", val: cycleData.exergyDestruction.evaporator_W, color: "bg-cyan-500" }
                    ].map((item) => {
                      const pct = (item.val / cycleData.exergyDestruction.total_W) * 100;
                      return (
                        <div key={item.name} className="mb-2 text-[11px]">
                          <div className="flex justify-between text-slate-300 mb-0.5">
                            <span>{item.name}</span>
                            <span>{item.val.toFixed(0)} W ({pct.toFixed(0)}%)</span>
                          </div>
                          <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                            <div className={`${item.color} h-full`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Viewport: 3D Cycle + Live P-h Diagram (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {cycleData.valid ? (
                <>
                  <Cycle3DView cycleData={cycleData} params={params} />
                  <PhaseDiagram cycleData={cycleData} />
                </>
              ) : (
                <div className="bg-rose-950/50 border border-rose-600 p-6 rounded-xl text-rose-200 text-sm">
                  {cycleData.error}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}



/*import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'

function App() {
  const [count, setCount] = useState(0)

  return (
    <>
      <section id="center">
        <div className="hero">
          <img src={heroImg} className="base" width="170" height="179" alt="" />
          <img src={reactLogo} className="framework" alt="React logo" />
          <img src={viteLogo} className="vite" alt="Vite logo" />
        </div>
        <div>
          <h1>Get started</h1>
          <p>
            Edit <code>src/App.jsx</code> and save to test <code>HMR</code>
          </p>
        </div>
        <button
          type="button"
          className="counter"
          onClick={() => setCount((count) => count + 1)}
        >
          Count is {count}
        </button>
      </section>

      <div className="ticks"></div>

      <section id="next-steps">
        <div id="docs">
          <svg className="icon" role="presentation" aria-hidden="true">
            <use href="/icons.svg#documentation-icon"></use>
          </svg>
          <h2>Documentation</h2>
          <p>Your questions, answered</p>
          <ul>
            <li>
              <a href="https://vite.dev/" target="_blank">
                <img className="logo" src={viteLogo} alt="" />
                Explore Vite
              </a>
            </li>
            <li>
              <a href="https://react.dev/" target="_blank">
                <img className="button-icon" src={reactLogo} alt="" />
                Learn more
              </a>
            </li>
          </ul>
        </div>
        <div id="social">
          <svg className="icon" role="presentation" aria-hidden="true">
            <use href="/icons.svg#social-icon"></use>
          </svg>
          <h2>Connect with us</h2>
          <p>Join the Vite community</p>
          <ul>
            <li>
              <a href="https://github.com/vitejs/vite" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#github-icon"></use>
                </svg>
                GitHub
              </a>
            </li>
            <li>
              <a href="https://chat.vite.dev/" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#discord-icon"></use>
                </svg>
                Discord
              </a>
            </li>
            <li>
              <a href="https://x.com/vite_js" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#x-icon"></use>
                </svg>
                X.com
              </a>
            </li>
            <li>
              <a href="https://bsky.app/profile/vite.dev" target="_blank">
                <svg
                  className="button-icon"
                  role="presentation"
                  aria-hidden="true"
                >
                  <use href="/icons.svg#bluesky-icon"></use>
                </svg>
                Bluesky
              </a>
            </li>
          </ul>
        </div>
      </section>

      <div className="ticks"></div>
      <section id="spacer"></section>
    </>
  )
}

export default App
*/