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

const RU_TO_EN_MAP: Array<[RegExp, string]> = [
  [/дракон[а-я]*/gi, 'dragon'],
  [/самура[йяюе]+/gi, 'samurai'],
  [/киберпанк[а-я]*/gi, 'cyberpunk'],
  [/неон[а-я]*/gi, 'neon'],
  [/кот[а-я]*|кошк[а-я]*/gi, 'cat'],
  [/волк[а-я]*/gi, 'wolf'],
  [/тигр[а-я]*/gi, 'tiger'],
  [/лев|льв[а-я]*/gi, 'lion'],
  [/зме[яию]+/gi, 'snake'],
  [/череп[а-я]*/gi, 'skull'],
  [/скелет[а-я]*/gi, 'skeleton'],
  [/огон[ь]|огнен[а-я]*|плам[яени]+/gi, 'fire flame'],
  [/вод[аыу]|океан[а-я]*|волн[а-я]*/gi, 'ocean wave'],
  [/космос[а-я]*|галактик[а-я]*|звезд[а-я]*/gi, 'space galaxy stars'],
  [/аниме/gi, 'anime'],
  [/робот[а-я]*/gi, 'robot mecha'],
  [/машин[а-я]*|авто|спорткар[а-я]*/gi, 'sports car'],
  [/цвет[ыок]+|роз[аыу]|сакур[а-я]*/gi, 'cherry blossom flower'],
  [/гор[аы]|лес[а-я]*|природ[а-я]*/gi, 'mountain forest'],
  [/молни[яию]+|гроз[аы]/gi, 'lightning'],
  [/ангел[а-я]*/gi, 'angel wings'],
  [/демон[а-я]*/gi, 'demon'],
  [/солнц[еа]|закат[а-я]*/gi, 'sunset sun'],
  [/лун[аыу]/gi, 'moon'],
  [/золо[т][а-я]*/gi, 'golden'],
  [/красн[а-я]*/gi, 'red'],
  [/син[ийяею]+|голуб[а-я]*/gi, 'blue'],
  [/зелен[а-я]*/gi, 'green'],
  [/фиолетов[а-я]*/gi, 'purple'],
  [/розов[а-я]*/gi, 'pink'],
  [/черн[а-я]*|темн[а-я]*/gi, 'dark black'],
  [/бел[а-я]*/gi, 'white'],
];

async function translatePromptToEnglish(prompt: string): Promise<string> {
  let text = prompt.trim();
  for (const [regex, en] of RU_TO_EN_MAP) {
    text = text.replace(regex, en);
  }
  // If Cyrillic characters still remain, translate via MyMemory free API
  if (/[а-яА-ЯёЁ]/.test(text)) {
    try {
      const res = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(prompt)}&langpair=ru|en`
      );
      if (res.ok) {
        const data = (await res.json()) as { responseData?: { translatedText?: string } };
        if (data?.responseData?.translatedText) {
          return data.responseData.translatedText;
        }
      }
    } catch {
      // fall through
    }
  }
  return text.replace(/[а-яА-ЯёЁ]+/g, '').trim() || 'dragon';
}

interface OpenverseResult {
  title?: string;
  url?: string;
  thumbnail?: string;
}

async function searchArtworkBySubject(englishQuery: string, seed: number): Promise<{
  imageUrl: string;
  imageBase64?: string;
}> {
  const cleanQuery = englishQuery
    .replace(/\b(hoodie|shirt|print|draw|generate|make|create)\b/gi, '')
    .trim();
  const searchQ = `${cleanQuery || 'dragon'} illustration art`;

  try {
    const res = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
        searchQ
      )}&extension=jpg,png&page_size=12`
    );
    if (res.ok) {
      const data = (await res.json()) as { results?: OpenverseResult[] };
      const results = (data.results ?? []).filter((r) => r.thumbnail || r.url);
      if (results.length > 0) {
        const picked = results[seed % results.length];
        const targetUrl = picked.thumbnail || picked.url!;
        // Fetch image bytes on server so browser & Printify have base64 with zero CORS/404 issues
        try {
          const imgRes = await fetch(targetUrl);
          if (imgRes.ok) {
            const buf = await imgRes.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let binary = '';
            for (let i = 0; i < bytes.length; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            const base64 = btoa(binary);
            return {
              imageUrl: `data:image/jpeg;base64,${base64}`,
              imageBase64: base64,
            };
          }
        } catch {
          return { imageUrl: targetUrl };
        }
      }
    }
  } catch {
    // fallback below
  }

  return {
    imageUrl:
      'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=700&q=80',
  };
}

function analyzePromptMood(prompt: string, englishQuery: string): {
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
  wantsNoPhoto: boolean;
  title: string;
} {
  const p = `${prompt} ${englishQuery}`.toLowerCase();
  let hue = 258;
  let sat = 52;
  let light = 18;
  let pattern: 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid' = 'solid';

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

  if (p.includes('dragon') || p.includes('fire') || p.includes('red') || p.includes('demon')) {
    hue = 352;
    sat = 62;
    light = 18;
  } else if (p.includes('ocean') || p.includes('blue') || p.includes('wave') || p.includes('ice')) {
    hue = 214;
    sat = 60;
    light = 20;
  } else if (p.includes('cyber') || p.includes('neon') || p.includes('purple')) {
    hue = 265;
    sat = 64;
    light = 20;
  } else if (p.includes('forest') || p.includes('green') || p.includes('snake')) {
    hue = 150;
    sat = 54;
    light = 18;
  } else if (p.includes('gold') || p.includes('sun') || p.includes('tiger') || p.includes('lion')) {
    hue = 36;
    sat = 65;
    light = 22;
  } else if (p.includes('pink') || p.includes('cherry') || p.includes('flower') || p.includes('anime')) {
    hue = 328;
    sat = 55;
    light = 26;
  } else if (p.includes('white') || p.includes('minimal') || p.includes('angel')) {
    hue = 240;
    sat = 10;
    light = 92;
  } else {
    hue = hash % 360;
  }

  // Only turn on a fabric pattern if explicitly requested in the prompt
  if (p.includes('grid') || p.includes('сетк')) pattern = 'grid';
  else if (p.includes('star') || p.includes('звезд')) pattern = 'speckle';
  else if (p.includes('acid') || p.includes('кислот')) pattern = 'acid';
  else if (p.includes('aurora') || p.includes('градиент') || p.includes('узор')) pattern = 'aurora';

  const primaryHex = hslToHex(hue, sat, light);
  const secondaryHex = hslToHex((hue + 38) % 360, Math.min(85, sat + 15), Math.min(60, light + 24));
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
    wantsNoPhoto,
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
      const userPrompt = (body.prompt || 'dragon').trim();
      const englishQuery = await translatePromptToEnglish(userPrompt);
      const mood = analyzePromptMood(userPrompt, englishQuery);

      let artworkUrl: string | null = null;
      let artworkBase64: string | undefined = undefined;

      if (!mood.wantsNoPhoto) {
        const seed = Math.floor(Math.random() * 100);
        const found = await searchArtworkBySubject(englishQuery, seed);
        artworkUrl = found.imageUrl;
        artworkBase64 = found.imageBase64;
      }

      return Response.json({
        artworkUrl,
        artworkBase64,
        primaryHex: mood.primaryHex,
        secondaryHex: mood.secondaryHex,
        contrastHex: mood.contrastHex,
        pattern: mood.pattern,
        suggestedTitle: mood.title,
      });
    }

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
      pattern: 'solid',
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'AI Studio error' },
      { status: 500 }
    );
  }
}
