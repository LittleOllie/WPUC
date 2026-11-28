import { useEffect, useRef } from 'react';
import type { PortalStage } from './portalTiming.ts';

type Particle = { x: number; y: number; vx: number; vy: number; size: number; hue: number; alpha: number };

type Props = {
  stage: PortalStage;
};

export function PortalParticles({ stage }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const particlesRef = useRef<Particle[]>([]);

  const live = stage === 'open' || stage === 'orbit' || stage === 'absorb' || stage === 'reveal';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !live) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    if (particlesRef.current.length === 0) {
      const count = Math.min(48, Math.floor((window.innerWidth * window.innerHeight) / 18000));
      particlesRef.current = Array.from({ length: count }, () => ({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 120,
        y: window.innerHeight * 0.42 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.6,
        size: 1.5 + Math.random() * 2.5,
        hue: 195 + Math.random() * 80,
        alpha: 0.35 + Math.random() * 0.45,
      }));
    }

    const cx = () => window.innerWidth / 2;
    const cy = () => window.innerHeight * 0.42;

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const centerX = cx();
      const centerY = cy();

      for (const p of particlesRef.current) {
        const dx = centerX - p.x;
        const dy = centerY - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const orbitStrength = stage === 'orbit' ? 0.018 : 0.008;
        p.vx += (-dy / dist) * orbitStrength + (dx / dist) * 0.004;
        p.vy += (dx / dist) * orbitStrength + (dy / dist) * 0.004;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;

        if (dist > 220) {
          p.x = centerX + (Math.random() - 0.5) * 40;
          p.y = centerY + (Math.random() - 0.5) * 40;
        }

        ctx.beginPath();
        ctx.fillStyle = `hsla(${p.hue}, 88%, 72%, ${p.alpha})`;
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(rafRef.current);
    };
  }, [live, stage]);

  if (!live && stage !== 'activate') return null;

  return <canvas ref={canvasRef} className="ch-portal-particles" aria-hidden="true" />;
}