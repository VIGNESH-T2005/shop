import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { prefersReducedMotion } from '../lib/motion';

function Bangles({ animate }: { animate: boolean }) {
  const group = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    if (animate) g.rotation.y += Math.min(delta, 0.05) * 0.22;
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -0.28 + pointer.current.y * 0.14, 0.06);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, 0.14 + pointer.current.x * 0.12, 0.06);
  });

  return (
    <group ref={group}>
      <mesh rotation={[Math.PI / 2.15, 0.12, 0.2]} position={[0, -0.28, 0]}>
        <torusGeometry args={[1.18, 0.085, 28, 96]} />
        <meshPhysicalMaterial color="#b05027" metalness={0.75} roughness={0.24} clearcoat={1} clearcoatRoughness={0.2} />
      </mesh>
      <mesh rotation={[Math.PI / 1.85, -0.08, -0.1]} position={[0, 0.02, 0.08]}>
        <torusGeometry args={[1.02, 0.075, 28, 96]} />
        <meshPhysicalMaterial color="#c79a4b" metalness={0.85} roughness={0.2} clearcoat={1} clearcoatRoughness={0.18} />
      </mesh>
      <mesh rotation={[Math.PI / 2.6, 0.22, 0.35]} position={[0, 0.3, -0.05]}>
        <torusGeometry args={[1.32, 0.07, 28, 96]} />
        <meshPhysicalMaterial color="#efe7d8" metalness={0.3} roughness={0.18} clearcoat={1} clearcoatRoughness={0.1} />
      </mesh>
      <mesh position={[0.1, -0.02, 0.55]}>
        <sphereGeometry args={[0.11, 24, 24]} />
        <meshPhysicalMaterial color="#253268" metalness={0.45} roughness={0.12} clearcoat={1} />
      </mesh>
    </group>
  );
}

function Scene({ animate }: { animate: boolean }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <pointLight position={[-4, 2, 3]} intensity={14} color="#ffb37a" distance={12} />
      <pointLight position={[3, -3, 2]} intensity={12} color="#93a4ff" distance={12} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={3} position={[0, 4, -6]} scale={[8, 8, 1]} color="#fff6e6" />
        <Lightformer intensity={1.6} position={[-5, 0, 2]} scale={[4, 6, 1]} color="#ffd9a8" />
        <Lightformer intensity={1.4} position={[5, -1, 2]} scale={[4, 6, 1]} color="#b9c4ff" />
      </Environment>
      <Bangles animate={animate} />
    </>
  );
}

/** Flat SVG bangles used when WebGL is unavailable, blocked or crashes. */
function FallbackRings({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true">
      <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_18px_28px_rgba(15,18,40,0.35)]">
        <ellipse cx="100" cy="138" rx="64" ry="22" fill="none" stroke="#b05027" strokeWidth="9" />
        <ellipse cx="100" cy="110" rx="56" ry="20" fill="none" stroke="#c79a4b" strokeWidth="8" />
        <ellipse cx="100" cy="84" rx="70" ry="24" fill="none" stroke="#efe7d8" strokeWidth="7" />
        <circle cx="114" cy="108" r="6" fill="#253268" />
      </svg>
    </div>
  );
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function detectWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Decorative 3D stack of lacquer bangles for the hero. Falls back to a flat SVG illustration without WebGL. */
export default function HeroRings({ className }: { className?: string }) {
  const [mode, setMode] = useState<'pending' | 'webgl' | 'fallback'>('pending');
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    setMode(detectWebGL() ? 'webgl' : 'fallback');
    setAnimate(!prefersReducedMotion());
  }, []);

  if (mode === 'pending') return <div className={className} aria-hidden="true" />;
  if (mode === 'fallback') return <FallbackRings className={className} />;

  return (
    <SceneBoundary fallback={<FallbackRings className={className} />}>
      <div className={className} aria-hidden="true">
        <Canvas
          dpr={[1, 1.5]}
          frameloop={animate ? 'always' : 'demand'}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          camera={{ position: [0, 0, 5.6], fov: 38 }}
          style={{ pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <Scene animate={animate} />
          </Suspense>
        </Canvas>
      </div>
    </SceneBoundary>
  );
}
