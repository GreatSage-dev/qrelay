"use client";

import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";

interface Props {
  chain: Hex[];
  cyclesPaid: number;
  maxPerPeriod: string;
}

export function HashChainStarburst({ chain, cyclesPaid, maxPerPeriod }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredCycle, setHoveredCycle] = useState<number | null>(null);

  const totalCycles = Math.max(chain.length - 1, 1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rays = Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      const len = 0.28 + ((i * 37) % 100) / 155;
      const cycleIdx = i % totalCycles;
      return { angle, len, cycleIdx };
    });

    let mouseX = -1000;
    let mouseY = -1000;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) * 0.44;

      ctx.clearRect(0, 0, w, h);

      let nearestCycle: number | null = null;
      let nearestDist = 42;

      for (const ray of rays) {
        const r = maxR * ray.len;
        const ex = cx + Math.cos(ray.angle) * r;
        const ey = cy + Math.sin(ray.angle) * r;
        const dist = Math.hypot(mouseX - ex, mouseY - ey);
        const isHot = dist < 42;
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestCycle = ray.cycleIdx;
        }

        const consumed = ray.cycleIdx < cyclesPaid;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = isHot
          ? "rgba(96, 242, 255, 0.85)"
          : consumed
            ? "rgba(61, 214, 140, 0.42)"
            : "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = isHot ? 1.5 : 0.9;
        ctx.stroke();

        const dotSize = isHot ? 5.5 : 3;
        ctx.fillStyle = isHot
          ? "#60f2ff"
          : consumed
            ? "#3dd68c"
            : "rgba(255, 255, 255, 0.72)";
        ctx.fillRect(ex - dotSize / 2, ey - dotSize / 2, dotSize, dotSize);
      }

      // Center root anchor
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      setHoveredCycle(nearestCycle);
    };

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    };

    const onLeave = () => {
      mouseX = -1000;
      mouseY = -1000;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => {
      resize();
      draw();
    });
    ro.observe(canvas);
    window.addEventListener("resize", resize);
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, [chain, cyclesPaid, totalCycles]);

  const activeCycle = hoveredCycle ?? Math.min(cyclesPaid, totalCycles - 1);
  const preimageIdx = Math.max(0, totalCycles - 1 - activeCycle);
  const preimageHex = chain[preimageIdx] ?? "0x0000000000000000";
  const isConsumed = activeCycle < cyclesPaid;

  return (
    <section id="hashchain" className="qr-section">
      <div className="qr-shell">
        <span className="qr-bracket">[ HASH CHAIN ]</span>
        <div className="qr-starburst-wrap">
          <canvas
            ref={canvasRef}
            className="qr-starburst-canvas"
            aria-label="Interactive post-quantum Keccak-256 hash chain visualizer"
          />
          <div className="qr-split-display">
            <span>Zero</span>
            <span>
              <span className="qr-split-dim">Infinite </span>Approvals
            </span>
          </div>
        </div>
        <div className="qr-starburst-readout num">
          {`CYCLE ${String(activeCycle + 1).padStart(2, "0")}/${String(totalCycles).padStart(2, "0")} · PREIMAGE ${preimageHex.slice(0, 14)}...${preimageHex.slice(-6)} · CAP ${maxPerPeriod} tUSD8 · ${isConsumed ? "CONSUMED (REPLAY LOCKED)" : "ARMED ONE-TIME PQ KEY"}`}
        </div>
      </div>
    </section>
  );
}
