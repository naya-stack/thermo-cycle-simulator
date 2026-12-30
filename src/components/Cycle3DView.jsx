import React, { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Text, Html, Cylinder, Box, Cone } from "@react-three/drei";
import * as THREE from "three";

// Animated refrigerant particles moving along the 4-state loop
function RefrigerantParticles({ massFlow, flashQuality, wetRisk }) {
  const meshRef = useRef();
  const count = 48;

  // Define closed rectangular loop waypoints:
  // State 1 (Bottom-Left) -> Compressor -> State 2 (Top-Left) -> Condenser -> State 3 (Top-Right) -> Valve -> State 4 (Bottom-Right) -> Evaporator -> State 1
  const curve = useMemo(() => {
    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-3.2, -1.6, 0), // State 1: Evaporator out
        new THREE.Vector3(-3.2, 0.0, 0),  // Compressor
        new THREE.Vector3(-3.2, 1.6, 0),  // State 2: Compressor discharge (Hot Vapor)
        new THREE.Vector3(0.0, 1.6, 0),   // Condenser middle
        new THREE.Vector3(3.2, 1.6, 0),   // State 3: Condenser out (Subcooled Liquid)
        new THREE.Vector3(3.2, 0.0, 0),   // Throttling Valve
        new THREE.Vector3(3.2, -1.6, 0),  // State 4: Valve out (Two-Phase Flash)
        new THREE.Vector3(0.0, -1.6, 0)   // Evaporator middle
      ],
      true
    );
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const offsets = useMemo(() => Array.from({ length: count }, (_, i) => i / count), [count]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const speed = Math.max(0.05, massFlow * 2.2);

    offsets.forEach((offset, i) => {
      const t = (offset + state.clock.elapsedTime * speed) % 1;
      const pos = curve.getPointAt(t);
      dummy.position.copy(pos);

      // Scale particle size based on vapor volume expansion (bigger in vapor, compact in liquid)
      const isVaporZone = t < 0.35 || t > 0.85;
      const scale = isVaporZone ? 0.09 : 0.055;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      // Color transition: State 1 (Cyan) -> State 2 (Crimson Hot) -> State 3 (Deep Blue Liquid) -> State 4 (Teal Two-Phase)
      const color = new THREE.Color();
      if (t < 0.15) color.set("#38bdf8");       // State 1: Low-P Vapor
      else if (t < 0.42) color.set("#ef4444");  // State 2: High-P Hot Discharge
      else if (t < 0.65) color.set("#2563eb");  // State 3: Subcooled Liquid
      else color.set(wetRisk ? "#f59e0b" : "#06b6d4"); // State 4: Flash Two-Phase
      meshRef.current.setColorAt(i, color);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshStandardMaterial roughness={0.2} metalness={0.1} />
    </instancedMesh>
  );
}

// Rotating Compressor Rotor inside transparent casing
function CompressorUnit({ position, powerKW, wetRisk }) {
  const rotorRef = useRef();
  useFrame((_, delta) => {
    if (rotorRef.current) {
      rotorRef.current.rotation.z -= delta * (2 + powerKW * 1.5);
    }
  });

  return (
    <group position={position}>
      <Cylinder args={[0.65, 0.65, 1.1, 24]} rotation={[0, 0, Math.PI / 2]}>
        <meshStandardMaterial color={wetRisk ? "#dc2626" : "#334155"} transparent opacity={0.35} />
      </Cylinder>
      <group ref={rotorRef}>
        <Box args={[0.9, 0.22, 0.22]}>
          <meshStandardMaterial color={wetRisk ? "#f87171" : "#f97316"} metalness={0.7} roughness={0.2} />
        </Box>
        <Box args={[0.22, 0.9, 0.22]}>
          <meshStandardMaterial color={wetRisk ? "#f87171" : "#f97316"} metalness={0.7} roughness={0.2} />
        </Box>
      </group>
      <Text position={[-1.45, 0, 0]} fontSize={0.22} color="#f8fafc" anchorX="right">
        {`COMPRESSOR\nW = ${powerKW.toFixed(2)} kW`}
      </Text>
    </group>
  );
}

// Throttling Valve (Two opposing cones representing isenthalpic restriction)
function ThrottlingValve({ position, flashQualityPct, valveExergyPct }) {
  return (
    <group position={position}>
      <Cone args={[0.38, 0.55, 16]} position={[0, 0.28, 0]} rotation={[Math.PI, 0, 0]}>
        <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.3} />
      </Cone>
      <Cone args={[0.38, 0.55, 16]} position={[0, -0.28, 0]}>
        <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.3} />
      </Cone>
      <Text position={[1.35, 0, 0]} fontSize={0.2} color="#fde047" anchorX="left">
        {`THROTTLING VALVE\nh4 = h3 (Isenthalpic)\nFlash x4 = ${flashQualityPct.toFixed(1)}%\nExergy Loss: ${valveExergyPct.toFixed(0)}%`}
      </Text>
    </group>
  );
}

export default function Cycle3DView({ cycleData, params }) {
  if (!cycleData || !cycleData.valid) return null;
  const { states, performance, exergyDestruction, warnings } = cycleData;

  return (
    <div className="relative w-full h-[460px] bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
      <div className="absolute top-3 left-4 z-10 bg-slate-900/80 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300">
        <span className="font-semibold text-cyan-400">3D Real-Time Multiphysics Loop</span> • Drag to Rotate, Scroll to Zoom
      </div>

      {warnings.wetCompressionRisk && (
        <div className="absolute top-3 right-4 z-10 bg-red-950/90 border border-red-500 text-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold animate-pulse">
          ⚠️ WET COMPRESSION RISK: Increase Superheat (ΔT_sup &lt; 1.5 K)
        </div>
      )}

      <Canvas camera={{ position: [0, 0, 7.2], fov: 45 }}>
        <ambientLight intensity={0.7} />
        <pointLight position={[5, 5, 5]} intensity={1.2} />
        <pointLight position={[-5, -5, 5]} intensity={0.6} />

        {/* Pipe Frame */}
        <mesh position={[0, 1.6, 0]}>
          <boxGeometry args={[6.4, 0.14, 0.14]} />
          <meshStandardMaterial color="#475569" transparent opacity={0.4} />
        </mesh>
        <mesh position={[0, -1.6, 0]}>
          <boxGeometry args={[6.4, 0.14, 0.14]} />
          <meshStandardMaterial color="#475569" transparent opacity={0.4} />
        </mesh>
        <mesh position={[-3.2, 0, 0]}>
          <boxGeometry args={[0.14, 3.2, 0.14]} />
          <meshStandardMaterial color="#475569" transparent opacity={0.4} />
        </mesh>
        <mesh position={[3.2, 0, 0]}>
          <boxGeometry args={[0.14, 3.2, 0.14]} />
          <meshStandardMaterial color="#475569" transparent opacity={0.4} />
        </mesh>

        {/* Condenser Heat Exchanger Box (Top) */}
        <group position={[0, 1.6, 0]}>
          <Box args={[2.8, 0.65, 0.65]}>
            <meshStandardMaterial color="#dc2626" transparent opacity={0.25} />
          </Box>
          <Text position={[0, 0.6, 0]} fontSize={0.21} color="#fca5a5">
            {`CONDENSER (Q_H = ${performance.Q_cond_kW.toFixed(2)} kW | P = ${(states[1].P_Pa / 1e5).toFixed(2)} bar)`}
          </Text>
        </group>

        {/* Evaporator Heat Exchanger Box (Bottom) */}
        <group position={[0, -1.6, 0]}>
          <Box args={[2.8, 0.65, 0.65]}>
            <meshStandardMaterial color="#0284c7" transparent opacity={0.25} />
          </Box>
          <Text position={[0, -0.65, 0]} fontSize={0.21} color="#7dd3fc">
            {`EVAPORATOR (Q_L = ${performance.Q_evap_kW.toFixed(2)} kW | P = ${(states[0].P_Pa / 1e5).toFixed(2)} bar)`}
          </Text>
        </group>

        {/* Compressor & Valve */}
        <CompressorUnit
          position={[-3.2, 0, 0]}
          powerKW={performance.W_comp_kW}
          wetRisk={warnings.wetCompressionRisk}
        />
        <ThrottlingValve
          position={[3.2, 0, 0]}
          flashQualityPct={performance.flash_quality_pct}
          valveExergyPct={exergyDestruction.valve_share_pct}
        />

        {/* State Node Markers (1, 2, 3, 4) */}
        {[
          { pos: [-3.2, -1.6, 0.25], st: states[0], label: "State 1" },
          { pos: [-3.2, 1.6, 0.25], st: states[1], label: "State 2" },
          { pos: [3.2, 1.6, 0.25], st: states[2], label: "State 3" },
          { pos: [3.2, -1.6, 0.25], st: states[3], label: "State 4" }
        ].map((node) => (
          <Html key={node.label} position={node.pos} center>
            <div className="bg-slate-900/95 border border-slate-600 px-2 py-1 rounded text-[10px] text-white whitespace-nowrap shadow-lg">
              <div className="font-bold text-amber-400">{node.label}</div>
              <div>T: {(node.st.T_K - 273.15).toFixed(1)} °C</div>
              <div>h: {(node.st.h / 1000).toFixed(1)} kJ/kg</div>
            </div>
          </Html>
        ))}

        {/* Moving Refrigerant Particles */}
        <RefrigerantParticles
          massFlow={params.mass_flow_kgs}
          flashQuality={performance.flash_quality_pct}
          wetRisk={warnings.wetCompressionRisk}
        />

        <OrbitControls enablePan={false} maxDistance={11} minDistance={4.5} />
      </Canvas>
    </div>
  );
}