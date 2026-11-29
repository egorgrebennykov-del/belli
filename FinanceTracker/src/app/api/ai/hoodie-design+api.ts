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

// High-resolution, zero-rate-limit graphic artworks compatible with Printify image upload
const CURATED_AI_ARTWORKS: Record<string, string[]> = {
  fire: [
    'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=700&q=80',
  ],
  cyber: [
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=700&q=80',
  ],
  ocean: [
    'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=700&q=80',
  ],
  forest: [
    'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=700&q=80',
  ],
  gold: [
    'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=700&q=80',
  ],
  pink: [
    'https://images.unsplash.com/photo-1558591710-4b4a1ae0f04d?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=700&q=80',
  ],
  minimal: [
    'https://images.unsplash.com/photo-1507608616759-54f48f0af0ee?auto=format&fit=crop&w=700&q=80',
    'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=700&q=80',
  ],
};

function analyzePromptMood(prompt: string): {
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
  artworkUrl: string | null;
  title: string;
} {
  const p = prompt.toLowerCase();
  let hue = 258;
  let sat = 55;
  let light = 22;
  let pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid' = 'aurora';
  let bucket: keyof typeof CURATED_AI_ARTWORKS = 'cyber';

  // Detect if user wants a blank/no-photo hoodie (just color/pattern)
  const wantsNoPhoto =
    p.includes('без фото') ||
    p.includes('без принта') ||
    p.includes('чист') ||
    p.includes('no print') ||
    p.includes('no photo') ||
    p.includes('blank') ||
    p.includes('plain');

  let hash = 0;
  for (let i = 0; i < p.length; i++) {
    hash = (hash * 31 + p.charCodeAt(i)) & 0xffff;
  }

  if (
    p.includes('fire') ||
    p.includes('red') ||
    p.includes('dragon') ||
    p.includes('лава') ||
    p.includes('огонь') ||
    p.includes('красн')
  ) {
    hue = 352;
    sat = 68;
    light = 26;
    pattern = 'acid';
    bucket = 'fire';
  } else if (
    p.includes('ocean') ||
    p.includes('blue') ||
    p.includes('wave') ||
    p.includes('ice') ||
    p.includes('син') ||
    p.includes('океан') ||
    p.includes('волн')
  ) {
    hue = 212;
    sat = 65;
    light = 24;
    pattern = 'aurora';
    bucket = 'ocean';
  } else if (
    p.includes('cyber') ||
    p.includes('neon') ||
    p.includes('purple') ||
    p.includes('violet') ||
    p.includes('кибер') ||
    p.includes('неон') ||
    p.includes('фиолет')
  ) {
    hue = 265;
    sat = 70;
    light = 24;
    pattern = 'grid';
    bucket = 'cyber';
  } else if (
    p.includes('forest') ||
    p.includes('emerald') ||
    p.includes('green') ||
    p.includes('matrix') ||
    p.includes('зелен') ||
    p.includes('лес')
  ) {
    hue = 152;
    sat = 58;
    light = 22;
    pattern = 'grid';
    bucket = 'forest';
  } else if (
    p.includes('gold') ||
    p.includes('sun') ||
    p.includes('star') ||
    p.includes('desert') ||
    p.includes('золот') ||
    p.includes('звезд') ||
    p.includes('желт')
  ) {
    hue = 38;
    sat = 72;
    light = 28;
    pattern = 'speckle';
    bucket = 'gold';
  } else if (
    p.includes('pink') ||
    p.includes('sakura') ||
    p.includes('rose') ||
    p.includes('розов') ||
    p.includes('сакур')
  ) {
    hue = 328;
    sat = 62;
    light = 30;
    pattern = 'aurora';
    bucket = 'pink';
  } else if (
    p.includes('minimal') ||
    p.includes('white') ||
    p.includes('cloud') ||
    p.includes('бел') ||
    p.includes('минимал')
  ) {
    hue = 240;
    sat = 12;
    light = 92;
    pattern = 'solid';
    bucket = 'minimal';
  } else if (p.includes('black') || p.includes('dark') || p.includes('черн') || p.includes('темн')) {
    hue = 250;
    sat = 18;
    light = 10;
    pattern = 'acid';
    bucket = 'cyber';
  } else {
    hue = hash % 360;
    const patterns: Array<'solid' | 'aurora' | 'grid' | 'speckle' | 'acid'> = [
      'aurora',
      'grid',
      'speckle',
      'acid',
    ];
    pattern = patterns[hash % patterns.length];
    const buckets = Object.keys(CURATED_AI_ARTWORKS) as Array<keyof typeof CURATED_AI_ARTWORKS>;
    bucket = buckets[hash % buckets.length];
  }

  // Explicit pattern overrides in prompt
  if (p.includes('grid') || p.includes('сетк')) pattern = 'grid';
  else if (p.includes('star') || p.includes('звезд')) pattern = 'speckle';
  else if (p.includes('acid') || p.includes('кислот')) pattern = 'acid';
  else if (p.includes('solid') || p.includes('однотон')) pattern = 'solid';

  const primaryHex = hslToHex(hue, sat, light);
  const secondaryHex = hslToHex((hue + 38) % 360, Math.min(85, sat + 15), Math.min(60, light + 22));
  const contrastHex = hslToHex((hue + 180) % 360, 70, 52);

  const pool = CURATED_AI_ARTWORKS[bucket];
  const artworkUrl = wantsNoPhoto ? null : pool[hash % pool.length];

  const cleanTitle = prompt
    .trim()
    .slice(0, 36)
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    primaryHex,
    secondaryHex,
    contrastHex,
    pattern,
    artworkUrl,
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

      return Response.json({
        artworkUrl: mood.artworkUrl,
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
