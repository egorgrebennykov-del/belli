function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return { r: 20, g: 20, b: 24 };
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 20, g: 20, b: 24 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const hNorm = ((h % 360) + 360) % 360;
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((hNorm / 60) % 2) - 1));
  const m = lNorm - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hNorm < 60) [r, g, b] = [c, x, 0];
  else if (hNorm < 120) [r, g, b] = [x, c, 0];
  else if (hNorm < 180) [r, g, b] = [0, c, x];
  else if (hNorm < 240) [r, g, b] = [0, x, c];
  else if (hNorm < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function analyzePromptMood(prompt: string): {
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
  title: string;
} {
  const p = prompt.toLowerCase();
  let hue = 258; // default Wavie electric violet
  let sat = 55;
  let light = 22;
  let pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid' = 'aurora';

  if (p.includes('fire') || p.includes('red') || p.includes('dragon') || p.includes('огонь') || p.includes('красн')) {
    hue = 352;
    sat = 68;
    light = 26;
    pattern = 'acid';
  } else if (p.includes('ocean') || p.includes('blue') || p.includes('cyber') || p.includes('ice') || p.includes('син') || p.includes('кибер')) {
    hue = 212;
    sat = 65;
    light = 24;
    pattern = 'grid';
  } else if (p.includes('forest') || p.includes('emerald') || p.includes('green') || p.includes('matrix') || p.includes('зелен')) {
    hue = 152;
    sat = 58;
    light = 22;
    pattern = 'grid';
  } else if (p.includes('gold') || p.includes('sun') || p.includes('desert') || p.includes('amber') || p.includes('золот') || p.includes('желт')) {
    hue = 38;
    sat = 72;
    light = 28;
    pattern = 'speckle';
  } else if (p.includes('pink') || p.includes('sakura') || p.includes('anime') || p.includes('розов')) {
    hue = 328;
    sat = 62;
    light = 30;
    pattern = 'aurora';
  } else if (p.includes('minimal') || p.includes('white') || p.includes('cloud') || p.includes('бел')) {
    hue = 240;
    sat = 12;
    light = 92;
    pattern = 'solid';
  } else {
    // Deterministic hue from prompt text
    let hash = 0;
    for (let i = 0; i < p.length; i++) {
      hash = (hash * 31 + p.charCodeAt(i)) & 0xffff;
    }
    hue = hash % 360;
    const patterns: Array<'solid' | 'aurora' | 'grid' | 'speckle' | 'acid'> = [
      'aurora',
      'grid',
      'speckle',
      'acid',
    ];
    pattern = patterns[hash % patterns.length];
  }

  const primaryHex = hslToHex(hue, sat, light);
  const secondaryHex = hslToHex((hue + 38) % 360, Math.min(85, sat + 15), Math.min(60, light + 22));
  const contrastHex = hslToHex((hue + 180) % 360, 70, 52);

  const cleanTitle = prompt
    .trim()
    .slice(0, 36)
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    primaryHex,
    secondaryHex,
    contrastHex,
    pattern,
    title: cleanTitle ? `Wavie AI: ${cleanTitle}` : 'Wavie AI Custom Hoodie',
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mode: 'prompt' | 'match-image';
      prompt?: string;
      currentHex?: string;
    };

    if (body.mode === 'prompt') {
      const userPrompt = (body.prompt || 'cyberpunk streetwear emblem').trim();
      const mood = analyzePromptMood(userPrompt);
      const seed = Math.floor(Math.random() * 90000) + 10000;
      const enhancedPrompt = `${userPrompt}, streetwear hoodie graphic print, centered vector artwork, high contrast, vibrant colors`;
      const artworkUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        enhancedPrompt
      )}?width=600&height=600&nologo=true&seed=${seed}`;

      return Response.json({
        artworkUrl,
        primaryHex: mood.primaryHex,
        secondaryHex: mood.secondaryHex,
        contrastHex: mood.contrastHex,
        pattern: mood.pattern,
        suggestedTitle: mood.title,
      });
    }

    // mode === 'match-image': generate harmonious palette from sampled RGB/HEX
    const base = hexToRgb(body.currentHex || '#6E56CF');
    const dominantHex = rgbToHex(base.r * 0.55, base.g * 0.55, base.b * 0.55);
    const vibrantHex = rgbToHex(
      Math.min(255, base.r * 1.15 + 18),
      Math.min(255, base.g * 1.15 + 18),
      Math.min(255, base.b * 1.15 + 18)
    );
    const complementHex = rgbToHex(255 - base.r * 0.7, 255 - base.g * 0.7, 255 - base.b * 0.7);

    return Response.json({
      dominantHex,
      vibrantHex,
      complementHex,
      pattern: 'aurora',
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'AI Studio error' },
      { status: 500 }
    );
  }
}
