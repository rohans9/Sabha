/** LivingCourtyard: tiny illustrated people walking with animated stride, gathering into debating clusters with gestures & speech bubbles. */
import { useEffect, useRef } from 'react';

type Mood = 'walk' | 'debate';

interface Person {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  mood: Mood;
  timer: number;
  groupId: number;
  shirt: string;
  skin: string;
  hair: string;
  stride: number;
  facing: number; // 1 = right, -1 = left
  speaking: number;
  bubbleKind: number; // 0 = dots, 1 = lines, 2 = question/idea
  scale: number;
}

interface Cluster {
  id: number;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

const SHIRTS_DARK = ['#ff7456', '#38d9c0', '#fbbf24', '#8ea0ff', '#f472b6', '#6ea8fe', '#a78bfa'];
const SHIRTS_LIGHT = ['#e03e1a', '#0d9488', '#d97706', '#4f46e5', '#db2777', '#2563eb', '#7c3aed'];
const SKINS = ['#f2cbb0', '#e0ac84', '#c98e62', '#a86f46', '#f5d5be'];
const HAIRS = ['#1b1a1f', '#2f2118', '#4a3222', '#26242d', '#5c3c28'];

export function LivingCourtyard() {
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
    let people: Person[] = [];
    let clusters: Cluster[] = [];
    let nextClusterId = 1;
    const mouse = { x: -9999, y: -9999, active: false };

    const isSafeSpot = (x: number, y: number) => {
      const cx = width / 2;
      const cy = height / 2;
      const dx = (x - cx) / (width * 0.34);
      const dy = (y - cy) / (height * 0.38);
      return dx * dx + dy * dy > 0.72;
    };

    const pickClusterPoint = () => {
      for (let i = 0; i < 24; i++) {
        const x = 95 + Math.random() * Math.max(200, width - 190);
        const y = 110 + Math.random() * Math.max(200, height - 190);
        if (isSafeSpot(x, y)) return { x, y };
      }
      return {
        x: Math.random() < 0.5 ? width * 0.14 : width * 0.86,
        y: height * (0.24 + Math.random() * 0.58),
      };
    };

    const seed = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      clusters = [];
      const clusterCount = width < 720 ? 3 : 5;
      for (let i = 0; i < clusterCount; i++) {
        const pt = pickClusterPoint();
        clusters.push({
          id: nextClusterId++,
          x: pt.x,
          y: pt.y,
          life: Math.random() * 400,
          maxLife: 480 + Math.random() * 340,
        });
      }

      const count = width < 720 ? 10 : 16;
      people = Array.from({ length: count }, (_, i) => {
        const cluster = clusters[i % clusters.length];
        const angle = (Math.PI * 2 * (i % 3)) / 3 + Math.random() * 0.5;
        const dist = 28 + Math.random() * 24;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0,
          vy: 0,
          tx: cluster.x + Math.cos(angle) * dist,
          ty: cluster.y + Math.sin(angle) * dist,
          mood: 'walk',
          timer: 140 + Math.random() * 260,
          groupId: cluster.id,
          shirt: String(i % 7),
          skin: SKINS[i % SKINS.length],
          hair: HAIRS[(i * 3) % HAIRS.length],
          stride: Math.random() * Math.PI * 2,
          facing: Math.random() < 0.5 ? 1 : -1,
          speaking: 0,
          bubbleKind: i % 3,
          scale: 0.92 + (i % 3) * 0.08,
        };
      });
    };

    const assignNewGroup = (p: Person) => {
      if (!clusters.length) return;
      const others = clusters.filter((c) => c.id !== p.groupId);
      const next = (others.length ? others : clusters)[Math.floor(Math.random() * (others.length || clusters.length))];
      const angle = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 28;
      p.groupId = next.id;
      p.tx = next.x + Math.cos(angle) * dist;
      p.ty = next.y + Math.sin(angle) * dist;
      p.mood = 'walk';
      p.timer = 200 + Math.random() * 320;
    };

    const drawPerson = (p: Person, shirtColor: string, isDark: boolean, t: number) => {
      const s = p.scale;
      const walking = p.mood === 'walk';
      const bob = walking ? Math.abs(Math.sin(p.stride)) * -2.2 : Math.sin(t * 0.002 + p.stride) * 0.5;
      const legSwing = walking ? Math.sin(p.stride) * 4.5 : 0;
      const armGesture = p.speaking > 0 ? Math.sin(t * 0.015) * 3.5 : walking ? -legSwing * 0.65 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = isDark ? 0.78 : 0.72;

      // Ground drop shadow
      ctx.beginPath();
      ctx.ellipse(0, 14 * s, 8 * s, 3.2 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? 'rgba(0,0,0,0.38)' : 'rgba(20,22,32,0.16)';
      ctx.fill();

      ctx.scale(p.facing * s, s);
      ctx.translate(0, bob);

      // Legs (animated walking stride)
      const legColor = isDark ? '#32364a' : '#2f3445';
      ctx.strokeStyle = legColor;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      // Back leg
      ctx.beginPath();
      ctx.moveTo(-2, 4);
      ctx.lineTo(-2 - legSwing, 13);
      ctx.stroke();
      // Front leg
      ctx.beginPath();
      ctx.moveTo(2, 4);
      ctx.lineTo(2 + legSwing, 13);
      ctx.stroke();

      // Torso / shirt
      ctx.fillStyle = shirtColor;
      ctx.beginPath();
      ctx.roundRect(-5.5, -7.5, 11, 13, 4.5);
      ctx.fill();

      // Front gesturing arm
      ctx.strokeStyle = p.skin;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(3, -4);
      if (p.speaking > 0) {
        ctx.lineTo(9.5, -7 + armGesture);
      } else {
        ctx.lineTo(4.5 + armGesture * 0.6, 2.5);
      }
      ctx.stroke();

      // Head
      ctx.fillStyle = p.skin;
      ctx.beginPath();
      ctx.arc(0, -13.5, 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Hair cap
      ctx.fillStyle = p.hair;
      ctx.beginPath();
      ctx.arc(-0.5, -14.8, 5.1, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();

      // Tiny eye dot for facing direction
      ctx.fillStyle = isDark ? '#14151a' : '#181a24';
      ctx.beginPath();
      ctx.arc(2.1, -13.2, 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Animated speech bubble when making a point
      if (p.speaking > 0) {
        const fade = Math.min(1, p.speaking / 18, (110 - p.speaking) / 14 + 0.2);
        const bx = p.x + p.facing * 14 * s;
        const by = p.y - 31 * s + Math.sin(t * 0.006) * 1.2;

        ctx.save();
        ctx.globalAlpha = fade * (isDark ? 0.92 : 0.95);
        ctx.fillStyle = isDark ? '#252836' : '#ffffff';
        ctx.strokeStyle = shirtColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - 12, by - 8, 24, 15, 6);
        ctx.fill();
        ctx.stroke();

        // Tiny animated talking dots inside bubble
        ctx.fillStyle = shirtColor;
        for (let d = 0; d < 3; d++) {
          const pulse = Math.sin(t * 0.014 - d * 1.1) * 1.2;
          ctx.beginPath();
          ctx.arc(bx - 5 + d * 5, by - 0.5 + pulse * 0.5, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const step = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      const isDark = document.documentElement.classList.contains('dark');
      const shirts = isDark ? SHIRTS_DARK : SHIRTS_LIGHT;

      // Refresh clusters periodically so new conversations form naturally
      for (const c of clusters) {
        c.life += 1;
        if (c.life > c.maxLife) {
          const pt = pickClusterPoint();
          c.x = pt.x;
          c.y = pt.y;
          c.life = 0;
          c.maxLife = 480 + Math.random() * 340;
          for (const p of people) {
            if (p.groupId === c.id) assignNewGroup(p);
          }
        }
      }

      // Draw faint soft floor rugs under active cluster spots
      for (const c of clusters) {
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 12, 46, 20, 0, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(20,22,32,0.035)';
        ctx.fill();
      }

      // Update positions
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        if (!prefersReduced) {
          const dx = p.tx - p.x;
          const dy = p.ty - p.y;
          const dist = Math.hypot(dx, dy);

          if (dist > 8) {
            p.mood = 'walk';
            p.vx += (dx / dist) * 0.042;
            p.vy += (dy / dist) * 0.042;
            p.stride += 0.14;
            if (Math.abs(p.vx) > 0.06) p.facing = p.vx >= 0 ? 1 : -1;
          } else {
            p.mood = 'debate';
            p.timer -= 1;
            const c = clusters.find((cl) => cl.id === p.groupId);
            if (c) p.facing = c.x >= p.x ? 1 : -1;
            if (p.speaking <= 0 && Math.random() < 0.0055) {
              p.speaking = 105;
            }
            if (p.timer <= 0) assignNewGroup(p);
          }

          if (p.speaking > 0) p.speaking -= 1;

          // Keep polite spacing
          for (let j = 0; j < people.length; j++) {
            if (i === j) continue;
            const o = people[j];
            const ox = p.x - o.x;
            const oy = p.y - o.y;
            const od = Math.hypot(ox, oy);
            if (od > 0.01 && od < 32) {
              const push = (32 - od) * 0.016;
              p.vx += (ox / od) * push;
              p.vy += (oy / od) * push;
            }
          }

          // Smoothly part around cursor
          if (mouse.active) {
            const mx = p.x - mouse.x;
            const my = p.y - mouse.y;
            const md = Math.hypot(mx, my);
            if (md > 0.01 && md < 110) {
              const force = (1 - md / 110) * 0.28;
              p.vx += (mx / md) * force;
              p.vy += (my / md) * force;
            }
          }

          p.vx *= 0.89;
          p.vy *= 0.89;
          const v = Math.hypot(p.vx, p.vy);
          if (v > 0.95) {
            p.vx = (p.vx / v) * 0.95;
            p.vy = (p.vy / v) * 0.95;
          }
          p.x += p.vx;
          p.y += p.vy;
        }
      }

      // Depth-sort by y so closer people overlap farther ones naturally
      const sorted = people.slice().sort((a, b) => a.y - b.y);
      for (const p of sorted) {
        drawPerson(p, shirts[Number(p.shirt) % shirts.length], isDark, t);
      }

      if (!prefersReduced) raf = requestAnimationFrame(step);
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
    };

    seed();
    raf = requestAnimationFrame(step);
    window.addEventListener('resize', seed);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', seed);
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
