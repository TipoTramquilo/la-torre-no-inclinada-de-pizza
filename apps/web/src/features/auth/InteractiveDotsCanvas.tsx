import { useEffect, useRef } from 'react';

interface InteractiveDotsCanvasProps {
  nightMode: boolean;
}

const SPACING = 15;
const RADIUS = 520;
const BASE_DOT_R = 1;
const MAX_BOOST_R = 1.15;
const WAVE_AMPLITUDE = 4.8;
const AMBIENT_AMPLITUDE = 1.5;

export function InteractiveDotsCanvas({ nightMode }: InteractiveDotsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let phase = 0;
    let ambientPhase = 0;

    let targetX = -9999;
    let targetY = -9999;
    let smoothX = -9999;
    let smoothY = -9999;
    let intensity = 0;
    let targetIntensity = 0;
    let lastTime = 0;

    const baseFill = nightMode ? 'rgba(210, 202, 191, 0.12)' : 'rgba(100, 114, 114, 0.18)';
    const glowRgb = nightMode ? '212, 162, 76' : '15, 92, 99';
    const baseAlpha = nightMode ? 0.12 : 0.18;
    const maxAlpha = nightMode ? 0.54 : 0.52;

    const drawFrame = (now: number) => {
      rafId = 0;
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      if (!reducedMotion) {
        if (smoothX < -5000 && targetX > -5000) {
          smoothX = targetX;
          smoothY = targetY;
        } else if (targetX > -5000) {
          const ease = 1 - Math.exp(-10 * dt);
          smoothX += (targetX - smoothX) * ease;
          smoothY += (targetY - smoothY) * ease;
        }
        const intEase = 1 - Math.exp(-7 * dt);
        intensity += (targetIntensity - intensity) * intEase;
        phase += dt * 3.8;
        ambientPhase += dt * 1.15;
      }

      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / SPACING) + 2;
      const rows = Math.ceil(height / SPACING) + 2;
      const hasWave = !reducedMotion && intensity > 0.008 && smoothX > -5000;

      const minCol = hasWave ? Math.max(0, Math.floor((smoothX - RADIUS) / SPACING)) : -1;
      const maxCol = hasWave ? Math.min(cols - 1, Math.ceil((smoothX + RADIUS) / SPACING)) : -1;
      const minRow = hasWave ? Math.max(0, Math.floor((smoothY - RADIUS) / SPACING)) : -1;
      const maxRow = hasWave ? Math.min(rows - 1, Math.ceil((smoothY + RADIUS) / SPACING)) : -1;
      const rSq = RADIUS * RADIUS;

      // Batch 1: gently breathing background dots outside the cursor radius in one fill()
      ctx.fillStyle = baseFill;
      ctx.beginPath();
      for (let row = 0; row < rows; row++) {
        const y = row * SPACING;
        const inRowRange = hasWave && row >= minRow && row <= maxRow;
        const rowTerm = row * 0.22;
        for (let col = 0; col < cols; col++) {
          const x = col * SPACING;
          if (inRowRange && col >= minCol && col <= maxCol) {
            const dx = x - smoothX;
            const dy = y - smoothY;
            if (dx * dx + dy * dy < rSq) continue;
          }
          let drawX = x;
          let drawY = y;
          if (!reducedMotion) {
            const a = col * 0.26 + rowTerm + ambientPhase;
            drawX += Math.cos(a) * AMBIENT_AMPLITUDE;
            drawY += Math.sin(a) * AMBIENT_AMPLITUDE;
          }
          ctx.moveTo(drawX + BASE_DOT_R, drawY);
          ctx.arc(drawX, drawY, BASE_DOT_R, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Batch 2: illuminated ripple dots inside the cursor radius
      if (hasWave) {
        for (let row = minRow; row <= maxRow; row++) {
          const y = row * SPACING;
          const dy = y - smoothY;
          const rowTerm = row * 0.22;
          for (let col = minCol; col <= maxCol; col++) {
            const x = col * SPACING;
            const dx = x - smoothX;
            const distSq = dx * dx + dy * dy;
            if (distSq >= rSq) continue;

            const dist = Math.sqrt(distSq);
            const norm = 1 - dist / RADIUS;
            const falloff = norm * norm * (3 - 2 * norm) * intensity;

            const a = col * 0.26 + rowTerm + ambientPhase;
            const ambX = Math.cos(a) * AMBIENT_AMPLITUDE;
            const ambY = Math.sin(a) * AMBIENT_AMPLITUDE;

            const wave = Math.sin(dist * 0.03 - phase);
            const shift = wave * WAVE_AMPLITUDE * falloff;
            const invDist = dist > 0.001 ? 1 / dist : 0;
            const drawX = x + ambX + dx * invDist * shift;
            const drawY = y + ambY + dy * invDist * shift;

            const dotR = BASE_DOT_R + MAX_BOOST_R * falloff * (0.72 + 0.28 * wave);
            const alpha = baseAlpha + (maxAlpha - baseAlpha) * falloff;

            ctx.fillStyle = `rgba(${glowRgb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(drawX, drawY, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (!reducedMotion && document.visibilityState === 'visible') {
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        lastTime = 0;
      }
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${String(width)}px`;
      canvas.style.height = `${String(height)}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      schedule();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      targetIntensity = 1;
      schedule();
    };

    const onPointerLeave = () => {
      targetIntensity = 0;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastTime = 0;
        schedule();
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [nightMode]);

  return (
    <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0" />
  );
}
