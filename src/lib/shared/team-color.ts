/**
 * The color a team is drawn in on the dark charts (donuts, outcome bars): its logo's main color, so
 * Notre Dame is gold and Syracuse orange rather than their navy brand colors. The logo is read once in
 * the browser (a small canvas, the most common bright, saturated hue); a logo that can't be read (a
 * host without CORS, an all-black or all-white mark) falls back to the brand color, lifted until it
 * reads on the dark panel. Cached in memory and in localStorage.
 */
import { useEffect, useState } from "react";

const memo = new Map<string, string | null>();
const KEY = "logo-color:v1:";

/** A brand color light enough to read on the dark panel: dark colors are lifted, hue kept. */
export function readableOnDark(hex: string): string {
  const rgb = toRgb(hex);
  if (!rgb) return hex;
  const [h, s, l] = toHsl(...rgb);
  if (l >= 0.45) return hex;
  return hslHex(h, Math.max(s, 0.35), 0.55);
}

function toRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHsl(r8: number, g8: number, b8: number): [number, number, number] {
  const [r, g, b] = [r8 / 255, g8 / 255, b8 / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [(h * 60 + 360) % 360, s, l];
}

export function hslHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return `#${[r, g, b]
    .map((v) =>
      Math.round((v + m) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Whether two colors are too alike to tell apart (RGB distance under ~60 of 441). */
export function closeColors(a: string, b: string): boolean {
  const x = toRgb(a);
  const y = toRgb(b);
  if (!x || !y) return false;
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 60;
}

/**
 * The logo's main color from its pixels (RGBA, 4 bytes each): the hue bin (15°) holding the most
 * bright, saturated, opaque pixels, averaged; null when no hue holds at least 8% of the logo.
 */
export function dominantColor(px: Uint8ClampedArray | number[]): string | null {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    opaque += 1;
    const [h, s, l] = toHsl(px[i], px[i + 1], px[i + 2]);
    if (s < 0.3 || l < 0.22 || l > 0.85) continue;
    const k = Math.floor(h / 15);
    const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n += 1;
    e.r += px[i];
    e.g += px[i + 1];
    e.b += px[i + 2];
    bins.set(k, e);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const e of bins.values()) if (!best || e.n > best.n) best = e;
  if (!best || !opaque || best.n < 0.08 * opaque) return null;
  const hex = `#${[best.r, best.g, best.b]
    .map((v) =>
      Math.round(v / best!.n)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
  return readableOnDark(hex);
}

function readLogo(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 40;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 40, 40);
        resolve(dominantColor(ctx.getImageData(0, 0, 40, 40).data));
      } catch {
        resolve(null); // a host without CORS taints the canvas
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** The team's chart color: its logo's main color once read, the readable brand color until then. */
export function useTeamColor(logoUrl: string | undefined, brand: string): string {
  const fallback = readableOnDark(brand.startsWith("#") || !brand ? brand : `#${brand}`);
  const cached = (): string | null | undefined => {
    if (!logoUrl) return null;
    if (memo.has(logoUrl)) return memo.get(logoUrl);
    try {
      const v = localStorage.getItem(KEY + logoUrl);
      if (v !== null) {
        const c = v || null;
        memo.set(logoUrl, c);
        return c;
      }
    } catch {
      // no storage
    }
    return undefined;
  };
  const [color, setColor] = useState<string | null | undefined>(cached);
  useEffect(() => {
    if (!logoUrl) return;
    const hit = cached();
    if (hit !== undefined) {
      setColor(hit);
      return;
    }
    let live = true;
    void readLogo(logoUrl).then((c) => {
      memo.set(logoUrl, c);
      try {
        localStorage.setItem(KEY + logoUrl, c ?? "");
      } catch {
        // no storage
      }
      if (live) setColor(c);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logoUrl]);
  return color ?? fallback;
}

/** The two sides' chart colors, never alike: the away side goes light grey when they clash. */
export function useMatchupColors(
  away: { logoUrl?: string; color: string },
  home: { logoUrl?: string; color: string },
): { away: string; home: string } {
  const h = useTeamColor(home.logoUrl, home.color);
  const a = useTeamColor(away.logoUrl, away.color);
  if (!closeColors(h, a)) return { home: h, away: a };
  // alike (two gold logos): the away side's brand color if that differs, else light grey
  const brand = readableOnDark(away.color.startsWith("#") ? away.color : `#${away.color}`);
  return { home: h, away: closeColors(h, brand) ? "var(--ink)" : brand };
}
