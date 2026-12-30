import { ThermoEngine } from "./ThermoEngine.js";

/**
 * NIST / IAPWS-IF97 Standard Reference Data for Saturated Water (H2O)
 * Covers Triple-point vicinity (25 °C) up to near-Critical region (350 °C)
 */
export const NIST_WATER_BENCHMARK = [
  { T_C: 25,  T_K: 298.15, Psat_kPa: 3.1699,   vf: 0.0010030, vg: 43.340,   hfg_kJ: 2441.7 },
  { T_C: 50,  T_K: 323.15, Psat_kPa: 12.352,   vf: 0.0010121, vg: 12.026,   hfg_kJ: 2382.0 },
  { T_C: 80,  T_K: 353.15, Psat_kPa: 47.416,   vf: 0.0010291, vg: 3.4053,   hfg_kJ: 2308.0 },
  { T_C: 100, T_K: 373.15, Psat_kPa: 101.42,   vf: 0.0010435, vg: 1.6720,   hfg_kJ: 2256.4 },
  { T_C: 150, T_K: 423.15, Psat_kPa: 476.16,   vf: 0.0010905, vg: 0.39248,  hfg_kJ: 2113.8 },
  { T_C: 200, T_K: 473.15, Psat_kPa: 1554.9,   vf: 0.0011565, vg: 0.12721,  hfg_kJ: 1939.8 },
  { T_C: 250, T_K: 523.15, Psat_kPa: 3976.2,   vf: 0.0012512, vg: 0.050085, hfg_kJ: 1715.3 },
  { T_C: 300, T_K: 573.15, Psat_kPa: 8587.9,   vf: 0.0014036, vg: 0.021659, hfg_kJ: 1404.6 },
  { T_C: 350, T_K: 623.15, Psat_kPa: 16529.0,  vf: 0.0017403, vg: 0.008806, hfg_kJ: 892.8  }
];

export class ValidationEngine {
  constructor() {
    this.engineWithPeneloux = new ThermoEngine("WATER");
    this.engineRawPR = new ThermoEngine("WATER");
    // Disable Péneloux shift in raw PR model to quantify error reduction
    this.engineRawPR.fluid = { ...this.engineRawPR.fluid, c_peneloux: 0 };
  }

  // Statistical Metrics: R^2 and MAPE (Mean Absolute Percentage Error)
  computeMetrics(actualArr, predArr) {
    const n = actualArr.length;
    const meanActual = actualArr.reduce((a, b) => a + b, 0) / n;

    let ssRes = 0;
    let ssTot = 0;
    let sumAbsPctErr = 0;

    for (let i = 0; i < n; i++) {
      const y = actualArr[i];
      const yHat = predArr[i];
      ssRes += Math.pow(y - yHat, 2);
      ssTot += Math.pow(y - meanActual, 2);
      sumAbsPctErr += Math.abs((y - yHat) / y) * 100;
    }

    const rSquared = 1 - ssRes / ssTot;
    const mape = sumAbsPctErr / n;
    return { rSquared, mape };
  }

  runFullBenchmark() {
    const rows = NIST_WATER_BENCHMARK.map((ref) => {
      const sim = this.engineWithPeneloux.solvePsat(ref.T_K);
      const raw = this.engineRawPR.solvePsat(ref.T_K);

      const propL = this.engineWithPeneloux.calcRealProperties(ref.T_K, sim.Psat, sim.Z_L);
      const propV = this.engineWithPeneloux.calcRealProperties(ref.T_K, sim.Psat, sim.Z_V);
      const sim_hfg_kJ = (propV.h - propL.h) / 1000;
      const sim_Psat_kPa = sim.Psat / 1000;

      return {
        T_C: ref.T_C,
        // Saturation Pressure
        nist_Psat: ref.Psat_kPa,
        sim_Psat: sim_Psat_kPa,
        err_Psat_pct: Math.abs((sim_Psat_kPa - ref.Psat_kPa) / ref.Psat_kPa) * 100,
        // Saturated Liquid Volume (Raw PR vs Péneloux-Corrected PR)
        nist_vf: ref.vf,
        raw_vf: raw.v_f,
        sim_vf: sim.v_f,
        err_raw_vf_pct: Math.abs((raw.v_f - ref.vf) / ref.vf) * 100,
        err_sim_vf_pct: Math.abs((sim.v_f - ref.vf) / ref.vf) * 100,
        // Saturated Vapor Volume
        nist_vg: ref.vg,
        sim_vg: sim.v_g,
        err_vg_pct: Math.abs((sim.v_g - ref.vg) / ref.vg) * 100,
        // Latent Heat of Vaporization
        nist_hfg: ref.hfg_kJ,
        sim_hfg: sim_hfg_kJ,
        err_hfg_pct: Math.abs((sim_hfg_kJ - ref.hfg_kJ) / ref.hfg_kJ) * 100
      };
    });

    const summary = {
      Psat_metrics: this.computeMetrics(rows.map((r) => r.nist_Psat), rows.map((r) => r.sim_Psat)),
      vf_raw_metrics: this.computeMetrics(rows.map((r) => r.nist_vf), rows.map((r) => r.raw_vf)),
      vf_peneloux_metrics: this.computeMetrics(rows.map((r) => r.nist_vf), rows.map((r) => r.sim_vf)),
      vg_metrics: this.computeMetrics(rows.map((r) => r.nist_vg), rows.map((r) => r.sim_vg)),
      hfg_metrics: this.computeMetrics(rows.map((r) => r.nist_hfg), rows.map((r) => r.sim_hfg))
    };

    return { rows, summary };
  }
}