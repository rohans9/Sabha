/** Subtle interactive cursor-reactive dot field rendered on a 60fps canvas. */
import { useEffect, useRef } from 'react';

interface Particle {
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export function InteractiveField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    const mouse = { x: -9999, y: -9999, active: false };
    const spacing = 42;
    const radius = 150;

    const buildGrid = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      particles = [];
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = (width - (cols - 1) * spacing) / 2;
      const offsetY = (height - (rows - 1) * spacing) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * spacing;
          const y = offsetY + r * spacing;
          particles.push({ ox: x, oy: y, x, y, vx: 0, vy: 0, r: 1.35 });
        }
      }
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      const isDark = document.documentElement.classList.contains('dark');
      const baseRgb = isDark ? '186, 192, 214' : '42, 46, 60';
      const accentRgb = isDark ? '255, 112, 74' : '224, 62, 26';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        // Gentle ambient wave drift
        const waveX = prefersReduced ? 0 : Math.sin(t * 0.00055 + p.oy * 0.012) * 1.8;
        const waveY = prefersReduced ? 0 : Math.cos(t * 0.00048 + p.ox * 0.011) * 1.8;
        const tx = p.ox + waveX;
        const ty = p.oy + waveY;

        let proximity = 0;
        if (mouse.active && !prefersReduced) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < radius && dist > 0.01) {
            const force = (1 - dist / radius);
            proximity = force;
            // Smooth radial push + slight swirl so it feels fluid
            const angle = Math.atan2(dy, dx);
            const push = force * force * 4.2;
            p.vx += Math.cos(angle) * push - Math.sin(angle) * force * 0.45;
            p.vy += Math.sin(angle) * push + Math.cos(angle) * force * 0.45;
          }
        }

        // Spring back home with damping
        p.vx += (tx - p.x) * 0.065;
        p.vy += (ty - p.y) * 0.065;
        p.vx *= 0.84;
        p.vy *= 0.84;
        p.x += p.vx;
        p.y += p.vy;

        const alpha = isDark
          ? 0.14 + proximity * 0.56
          : 0.13 + proximity * 0.52;
        const dotR = p.r + proximity * 1.9;

        ctx.beginPath();
        ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
        if (proximity > 0.06) {
          ctx.fillStyle = `rgba(${accentRgb}, ${alpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(${baseRgb}, ${alpha.toFixed(3)})`;
        }
        ctx.fill();
      }

      if (!prefersReduced) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
    };

    buildGrid();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', buildGrid);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', buildGrid);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0"
      aria-hidden
    />
  );
}
