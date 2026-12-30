import { ThermoEngine } from "./ThermoEngine.js";

export class VaporCompressionCycleEngine {
  constructor(fluidKey = "R134A") {
    this.thermo = new ThermoEngine(fluidKey);
  }

  setFluid(fluidKey) {
    this.thermo.setFluid(fluidKey);
  }

  /**
   * Solves full 4-state Vapor-Compression Cycle using Real-Fluid Departure Functions
   * State 1: Evaporator Outlet / Compressor Inlet
   * State 2: Compressor Outlet / Condenser Inlet (with Isentropic Efficiency eta_s)
   * State 3: Condenser Outlet / Throttling Valve Inlet (Saturated or Subcooled Liquid)
   * State 4: Throttling Valve Outlet / Evaporator Inlet (Isenthalpic Flash: h4 = h3)
   */
  solveCycle(params) {
    const {
      T_evap_C = -10,        // Evaporator saturation temp (°C)
      T_cond_C = 40,         // Condenser saturation temp (°C)
      superheat_K = 5.0,     // Degree of superheat at State 1 (K)
      subcool_K = 3.0,       // Degree of subcooling at State 3 (K)
      eta_comp = 0.80,       // Compressor isentropic efficiency (0..1)
      mass_flow_kgs = 0.05,  // Refrigerant mass flow rate (kg/s)
      T_ambient_C = 25       // Dead-state ambient temperature for Exergy analysis (°C)
    } = params;

    const T_evap = T_evap_C + 273.15;
    const T_cond = T_cond_C + 273.15;
    const T_0 = T_ambient_C + 273.15;

    // 1. Solve Saturation Pressures via Equal Fugacity Criterion
    const satLow = this.thermo.solvePsat(T_evap);
    const satHigh = this.thermo.solvePsat(T_cond);

    if (!satLow || !satHigh || T_cond <= T_evap) {
      return { valid: false, error: "Invalid operating temperatures (must satisfy T_evap < T_cond < Tc)." };
    }

    const P_low = satLow.Psat;
    const P_high = satHigh.Psat;

    // Saturation properties at Low & High pressures
    const prop1f = this.thermo.calcRealProperties(T_evap, P_low, satLow.Z_L);
    const prop1g = this.thermo.calcRealProperties(T_evap, P_low, satLow.Z_V);
    const prop3f = this.thermo.calcRealProperties(T_cond, P_high, satHigh.Z_L);
    const prop3g = this.thermo.calcRealProperties(T_cond, P_high, satHigh.Z_V);

    // --- STATE 1: Compressor Inlet (Superheated Vapor if superheat_K > 0) ---
    const T1 = T_evap + superheat_K;
    const roots1 = this.thermo.solveCompressibilityRoots(T1, P_low);
    const Z1 = roots1[roots1.length - 1];
    const state1 = {
      id: 1,
      name: "Compressor Inlet",
      T_K: T1,
      P_Pa: P_low,
      x: superheat_K > 0 ? 1.0 : 1.0,
      phase: superheat_K > 0 ? "Superheated Vapor" : "Saturated Vapor",
      ...this.thermo.calcRealProperties(T1, P_low, Z1)
    };

    // --- STATE 2: Compressor Outlet (Real Non-Isentropic Compression) ---
    // First find Isentropic Outlet Temperature T2s where s(T2s, P_high) = s1 via Newton-Raphson
    let T2s = T_cond + superheat_K + 25;
    for (let iter = 0; iter < 40; iter++) {
      const r = this.thermo.solveCompressibilityRoots(T2s, P_high);
      const Z = r[r.length - 1];
      const p = this.thermo.calcRealProperties(T2s, P_high, Z);

      const r_dT = this.thermo.solveCompressibilityRoots(T2s + 0.05, P_high);
      const p_dT = this.thermo.calcRealProperties(T2s + 0.05, P_high, r_dT[r_dT.length - 1]);

      const ds_dT = (p_dT.s - p.s) / 0.05;
      const err = p.s - state1.s;
      if (Math.abs(err) < 1e-4) break;
      T2s -= err / ds_dT;
    }

    const roots2s = this.thermo.solveCompressibilityRoots(T2s, P_high);
    const prop2s = this.thermo.calcRealProperties(T2s, P_high, roots2s[roots2s.length - 1]);

    // Actual enthalpy h2 = h1 + (h2s - h1) / eta_comp
    const h2_actual = state1.h + (prop2s.h - state1.h) / eta_comp;

    // Solve actual discharge temperature T2 where h(T2, P_high) = h2_actual
    let T2 = T2s + 10;
    for (let iter = 0; iter < 40; iter++) {
      const r = this.thermo.solveCompressibilityRoots(T2, P_high);
      const p = this.thermo.calcRealProperties(T2, P_high, r[r.length - 1]);

      const r_dT = this.thermo.solveCompressibilityRoots(T2 + 0.05, P_high);
      const p_dT = this.thermo.calcRealProperties(T2 + 0.05, P_high, r_dT[r_dT.length - 1]);

      const dh_dT = (p_dT.h - p.h) / 0.05;
      const err = p.h - h2_actual;
      if (Math.abs(err) < 1.0) break;
      T2 -= err / dh_dT;
    }

    const roots2 = this.thermo.solveCompressibilityRoots(T2, P_high);
    const prop2 = this.thermo.calcRealProperties(T2, P_high, roots2[roots2.length - 1]);
    const state2 = {
      id: 2,
      name: "Compressor Discharge",
      T_K: T2,
      P_Pa: P_high,
      x: 1.0,
      phase: "High-Pressure Superheated Vapor",
      ...prop2
    };

    // --- STATE 3: Condenser Outlet (Subcooled or Saturated Liquid) ---
    const T3 = T_cond - subcool_K;
    const roots3 = this.thermo.solveCompressibilityRoots(T3, P_high);
    const prop3 = subcool_K > 0 ? this.thermo.calcRealProperties(T3, P_high, roots3[0]) : prop3f;
    const state3 = {
      id: 3,
      name: "Condenser Outlet",
      T_K: T3,
      P_Pa: P_high,
      x: 0.0,
      phase: subcool_K > 0 ? "Subcooled Liquid" : "Saturated Liquid",
      ...prop3
    };

    // --- STATE 4: Throttling Valve Outlet (Isenthalpic Expansion: h4 = h3) ---
    const h4 = state3.h;
    const x4 = Math.max(0, Math.min(1, (h4 - prop1f.h) / (prop1g.h - prop1f.h)));
    const s4 = prop1f.s + x4 * (prop1g.s - prop1f.s);
    const v4 = prop1f.v + x4 * (prop1g.v - prop1f.v);
    const u4 = prop1f.u + x4 * (prop1g.u - prop1f.u);

    const state4 = {
      id: 4,
      name: "Valve Outlet (Flash)",
      T_K: T_evap,
      P_Pa: P_low,
      x: x4,
      phase: `Two-Phase Mixture (${(x4 * 100).toFixed(1)}% Flash Vapor)`,
      h: h4,
      s: s4,
      v: v4,
      u: u4
    };

    // --- FIRST LAW ENERGY & PERFORMANCE METRICS ---
    const W_comp_W = mass_flow_kgs * (state2.h - state1.h); // Compressor Power (W)
    const Q_evap_W = mass_flow_kgs * (state1.h - state4.h); // Cooling Capacity (W)
    const Q_cond_W = mass_flow_kgs * (state2.h - state3.h); // Heat Rejected (W)
    const COP_actual = Q_evap_W / W_comp_W;
    const COP_carnot = T_evap / (T_cond - T_evap);
    const second_law_eff_pct = (COP_actual / COP_carnot) * 100;

    // --- SECOND LAW EXERGY DESTRUCTION AUDIT (X_dest = m * T0 * s_gen) ---
    const T_boundary_evap = T_evap + 5; // Cold space temperature
    const T_boundary_cond = T_cond - 5; // Warm sink temperature

    const Sgen_comp = mass_flow_kgs * (state2.s - state1.s);
    const Sgen_cond = mass_flow_kgs * (state3.s - state2.s + (state2.h - state3.h) / T_boundary_cond);
    const Sgen_valve = mass_flow_kgs * (state4.s - state3.s); // Pure throttling irreversibility!
    const Sgen_evap = mass_flow_kgs * (state1.s - state4.s - (state1.h - state4.h) / T_boundary_evap);

    const Xdest_comp_W = Math.max(0, T_0 * Sgen_comp);
    const Xdest_cond_W = Math.max(0, T_0 * Sgen_cond);
    const Xdest_valve_W = Math.max(0, T_0 * Sgen_valve);
    const Xdest_evap_W = Math.max(0, T_0 * Sgen_evap);
    const Xdest_total_W = Xdest_comp_W + Xdest_cond_W + Xdest_valve_W + Xdest_evap_W;
   
    // --- EVAPORATOR NUCLEATE BOILING (YOUNG-LAPLACE + CLAUSIUS-CLAPEYRON) ---
    const Tr_evap = T_evap / this.thermo.fluid.Tc;
    const sigma_evap = this.thermo.fluid.sigma_0 * Math.pow(
      Math.max(0, (1 - Tr_evap) / (1 - 298.15 / this.thermo.fluid.Tc)),
      1.222
    );
    const r_cavity = 10e-6; // 10 micron copper tube micro-cavity radius
    const laplace_dP_Pa = (2 * sigma_evap) / r_cavity;

    const h_fg_evap = prop1g.h - prop1f.h;
    const v_fg_evap = prop1g.v - prop1f.v;
    const dPsat_dT = h_fg_evap / (T_evap * v_fg_evap); // Clausius-Clapeyron slope
    const required_wall_superheat_K = laplace_dP_Pa / dPsat_dT;

    // --- PHASE DOME DATA FOR LIVE P-h DIAGRAM ---
    const dome = this.generatePhDome();

    return {
      valid: true,
      states: [state1, state2, state3, state4],
      performance: {
        W_comp_kW: W_comp_W / 1000,
        Q_evap_kW: Q_evap_W / 1000,
        Q_cond_kW: Q_cond_W / 1000,
        COP_actual,
        COP_carnot,
        second_law_eff_pct,
        pressure_ratio: P_high / P_low,
        flash_quality_pct: x4 * 100
      },
      exergyDestruction: {
        compressor_W: Xdest_comp_W,
        condenser_W: Xdest_cond_W,
        throttlingValve_W: Xdest_valve_W,
        evaporator_W: Xdest_evap_W,
        total_W: Xdest_total_W,
        valve_share_pct: (Xdest_valve_W / Xdest_total_W) * 100
      },
      warnings: {
        wetCompressionRisk: superheat_K < 1.5,
        highDischargeTemp: T2 - 273.15 > 110
      },
      
      nucleateBoiling: {
        surfaceTension_mNm: sigma_evap * 1000,
        laplace_dP_kPa: laplace_dP_Pa / 1000,
        wallSuperheat_K: required_wall_superheat_K
      },
      
      dome
    };
  }

  // Generates Saturated Liquid (hf) and Vapor (hg) Dome for Live P-h Plot
  generatePhDome() {
    const Tc = this.thermo.fluid.Tc;
    const T_min = Tc * 0.55;
    const T_max = Tc * 0.985;
    const steps = 35;
    const domePoints = [];

    for (let i = 0; i <= steps; i++) {
      const T = T_min + (i / steps) * (T_max - T_min);
      const sat = this.thermo.solvePsat(T);
      if (!sat) continue;
      const pL = this.thermo.calcRealProperties(T, sat.Psat, sat.Z_L);
      const pV = this.thermo.calcRealProperties(T, sat.Psat, sat.Z_V);
      domePoints.push({
        T_C: T - 273.15,
        P_bar: sat.Psat / 1e5,
        hf_kJ: pL.h / 1000,
        hg_kJ: pV.h / 1000
      });
    }
    return domePoints;
  }
}