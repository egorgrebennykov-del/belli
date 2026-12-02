export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
export type HoodiePrintStyle = 'all-over' | 'brush-art' | 'vintage-poster' | 'minimal-emblem';

export interface HoodieObjectLayer {
  id: string;
  kind: 'text' | 'symbol';
  content: string;
  x: number; // 0..100 (% of hoodie canvas width)
  y: number; // 0..100 (% of hoodie canvas height)
  size: number; // px font size (12..48)
  rotation: number; // degrees (-45..45)
  color: string;
  fontStyle?: 'bold' | 'script' | 'editorial';
}

/**
 * SVG masks for organic painterly brush edges (like Image 2)
 * and distressed grunge vertical poster edges (like Image 3).
 */
export const BRUSH_ART_MASK_SVG = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="none">
    <path fill="black" d="M22,26 C36,12 58,19 78,12 C102,4 128,15 152,11 C172,8 186,22 184,40 C193,58 182,76 190,96 C196,114 184,132 188,150 C192,168 176,184 156,183 C136,192 114,182 94,188 C70,194 48,183 28,185 C12,186 7,168 14,150 C4,130 16,112 9,92 C3,72 17,56 12,38 C10,28 16,30 22,26 Z"/>
  </svg>`
)}")`;

export const VINTAGE_POSTER_MASK_SVG = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" preserveAspectRatio="none">
    <path fill="black" d="M12,10 L26,6 L38,14 L54,5 L70,12 L88,4 L108,11 L126,5 L146,12 L164,6 L184,11 L192,28 L186,46 L194,68 L187,90 L195,114 L186,138 L193,162 L185,186 L194,210 L186,234 L190,250 L172,254 L154,246 L136,255 L116,248 L96,256 L76,247 L56,254 L36,246 L16,252 L8,234 L15,212 L6,188 L14,164 L7,140 L15,116 L6,92 L14,68 L8,44 L14,24 Z"/>
  </svg>`
)}")`;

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
  [/машин[а-я]*|автомобил[а-я]*|тачк[а-я]*|спорткар[а-я]*|авто/gi, 'sports car'],
  [/мотоцикл[а-я]*|байк[а-я]*/gi, 'motorcycle'],
  [/самолет[а-я]*/gi, 'airplane'],
  [/дракон[а-я]*/gi, 'dragon'],
  [/самура[йяюе]+/gi, 'samurai'],
  [/киберпанк[а-я]*/gi, 'cyberpunk'],
  [/неон[а-я]*/gi, 'neon'],
  [/кот[а-я]*|кошк[а-я]*|котик[а-я]*/gi, 'cat'],
  [/собак[а-я]*|пес|пёс|щенок[а-я]*/gi, 'dog'],
  [/волк[а-я]*/gi, 'wolf'],
  [/тигр[а-я]*/gi, 'tiger'],
  [/лев|льв[а-я]*/gi, 'lion'],
  [/медвед[ьяюе]+/gi, 'bear'],
  [/ор[её]л|птиц[а-я]*/gi, 'eagle'],
  [/зме[яию]+/gi, 'snake'],
  [/акул[а-я]*/gi, 'shark'],
  [/череп[а-я]*/gi, 'skull'],
  [/скелет[а-я]*/gi, 'skeleton'],
  [/огон[ь]|огнен[а-я]*|плам[яени]+/gi, 'fire flame'],
  [/вод[аыу]|океан[а-я]*|волн[а-я]*|мор[ея]/gi, 'ocean waves'],
  [/пальм[а-я]*|пляж[а-я]*|тропик[а-я]*/gi, 'tropical palm beach'],
  [/космос[а-я]*|галактик[а-я]*|звезд[а-я]*|планет[а-я]*/gi, 'space galaxy nebula'],
  [/аниме/gi, 'anime illustration'],
  [/робот[а-я]*/gi, 'robot mecha'],
  [/цвет[ыок]+|роз[аыу]|сакур[а-я]*/gi, 'floral sakura'],
  [/гор[аы]|лес[а-я]*|природ[а-я]*|дерев[оья]+/gi, 'mountain forest'],
  [/молни[яию]+|гроз[аы]/gi, 'lightning storm'],
  [/ангел[а-я]*|крыл[ья]+/gi, 'angel wings'],
  [/демон[а-я]*/gi, 'demon'],
  [/солнц[еа]|закат[а-я]*/gi, 'sunset'],
  [/лун[аыу]/gi, 'moon'],
  [/город[а-я]*|ноч[ьи]/gi, 'night city'],
  [/музык[а-я]*|гитар[а-я]*/gi, 'electric guitar'],
  [/сердц[еа]|любов[ьи]/gi, 'heart'],
  [/корон[а-я]*/gi, 'crown'],
  [/меч[а-я]*|катан[а-я]*/gi, 'katana'],
  [/золо[т][а-я]*/gi, 'golden'],
  [/красн[а-я]*/gi, 'red'],
  [/син[ийяею]+|голуб[а-я]*/gi, 'blue'],
  [/зелен[а-я]*/gi, 'green'],
  [/фиолетов[а-я]*/gi, 'purple'],
  [/розов[а-я]*/gi, 'pink'],
  [/черн[а-я]*|темн[а-я]*/gi, 'black'],
  [/бел[а-я]*/gi, 'white'],
];

async function translateToEnglish(prompt: string): Promise<string> {
  let text = prompt.trim();
  for (const [regex, en] of RU_TO_EN_MAP) {
    text = text.replace(regex, en);
  }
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
  return text.replace(/[а-яА-ЯёЁ]+/g, '').trim() || prompt.trim();
}

interface OpenverseImage {
  title?: string;
  url?: string;
  thumbnail?: string;
}

const STYLE_ROTATION: HoodiePrintStyle[] = ['all-over', 'brush-art', 'vintage-poster', 'minimal-emblem'];
let styleCycleCursor = 0;
let lastPickedUrl: string | null = null;

function pickCreativePosterLines(p: string): [string, string] {
  if (p.includes('ocean') || p.includes('wave') || p.includes('sea') || p.includes('beach') || p.includes('palm')) {
    const opts: Array<[string, string]> = [
      ['Sea', 'see you'],
      ['Endless', 'Tide'],
      ['Wild', 'Coast'],
      ['Salt &', 'Horizon'],
    ];
    return opts[Math.floor(Math.random() * opts.length)];
  }
  if (p.includes('dragon') || p.includes('fire') || p.includes('demon')) {
    return ['Ember', 'Reign'];
  }
  if (p.includes('space') || p.includes('galaxy') || p.includes('moon')) {
    return ['Beyond', 'Orbit'];
  }
  if (p.includes('cyber') || p.includes('neon') || p.includes('city')) {
    return ['Neon', 'Pulse'];
  }
  if (p.includes('mountain') || p.includes('forest')) {
    return ['Into the', 'Wild'];
  }
  if (p.includes('sunset') || p.includes('sun')) {
    return ['Golden', 'Hour'];
  }
  if (p.includes('flower') || p.includes('sakura')) {
    return ['Bloom', 'Club'];
  }
  const generic: Array<[string, string]> = [
    ['Wavie', 'Studio'],
    ['Dream', 'State'],
    ['After', 'Hours'],
  ];
  return generic[Math.floor(Math.random() * generic.length)];
}

export async function generateAiHoodieDesign(
  userPrompt: string,
  userApiKey?: string
): Promise<{
  artworkUrl: string | null;
  printStyle: HoodiePrintStyle;
  position: 'front' | 'back';
  useGradient: boolean;
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  gradientAngle: number;
  pattern: HoodiePattern;
  objects: HoodieObjectLayer[];
  suggestedTitle: string;
  provider?: string;
  artDirectionNote?: string;
  needsApiKey?: boolean;
}> {
  // 1. Try REAL Generative AI first (Gemini Image AI / OpenAI gpt-image-1 / FLUX.1-schnell)
  // so the AI truly invents and draws a 100% original design from scratch!
  let needsApiKey = false;
  if (process.env.EXPO_OS === 'web') {
    try {
      const apiRes = await fetch('/api/ai/generate-hoodie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userPrompt, userApiKey }),
      });
      const apiData = (await apiRes.json().catch(() => ({}))) as {
        artworkUrl?: string;
        fabricHex?: string;
        printStyle?: HoodiePrintStyle;
        position?: 'front' | 'back';
        suggestedTitle?: string;
        provider?: string;
        artDirectionNote?: string;
        needsApiKey?: boolean;
      };

      if (apiRes.ok && apiData.artworkUrl) {
        const fab = apiData.fabricHex || '#F4EFE2';
        const isLight = fab.startsWith('#F') || fab.startsWith('#E') || fab.startsWith('#D');
        return {
          artworkUrl: apiData.artworkUrl,
          printStyle: apiData.printStyle || 'brush-art',
          position: apiData.position || 'front',
          useGradient: false,
          primaryHex: fab,
          secondaryHex: fab,
          contrastHex: isLight ? '#18181E' : '#FAF7F2',
          gradientAngle: 135,
          pattern: 'solid',
          objects: [],
          suggestedTitle: apiData.suggestedTitle || `Wavie AI: ${userPrompt.trim().slice(0, 28)}`,
          provider: apiData.provider || 'Generative AI',
          artDirectionNote: apiData.artDirectionNote,
          needsApiKey: false,
        };
      }
      if (apiData.needsApiKey) {
        needsApiKey = true;
      }
    } catch {
      // fall through to local fallback
    }
  }

  const english = await translateToEnglish(userPrompt);
  const p = `${userPrompt} ${english}`.toLowerCase();

  const wantsNoPhoto =
    p.includes('без фото') ||
    p.includes('без принта') ||
    p.includes('чист') ||
    p.includes('no print') ||
    p.includes('no photo') ||
    p.includes('blank') ||
    p.includes('plain');

  // 1. Choose a creative layout style (respect explicit keywords, otherwise rotate through diverse styles!)
  let printStyle: HoodiePrintStyle;
  if (p.includes('all over') || p.includes('все худи') || p.includes('всё худи') || p.includes('полностью') || p.includes('3d')) {
    printStyle = 'all-over';
  } else if (p.includes('постер') || p.includes('poster') || p.includes('винтаж') || p.includes('vintage') || p.includes('надпис')) {
    printStyle = 'vintage-poster';
  } else if (p.includes('кисть') || p.includes('акварел') || p.includes('brush') || p.includes('paint') || p.includes('спин')) {
    printStyle = 'brush-art';
  } else {
    printStyle = STYLE_ROTATION[styleCycleCursor % STYLE_ROTATION.length];
    styleCycleCursor += 1;
  }

  // Place brush-art occasionally on the back (like Image 2!), or if user explicitly mentions back
  const position: 'front' | 'back' =
    p.includes('спин') || p.includes('back')
      ? 'back'
      : printStyle === 'brush-art' && Math.random() > 0.45
        ? 'back'
        : 'front';

  // 2. Pick editorial garment fabric colors tailored to the chosen style (NOT muddy dark grey every time!)
  let primaryHex = '#F4EFE2'; // warm cream (like Image 3)
  let secondaryHex = '#E5DEC9';
  let useGradient = false;
  let pattern: HoodiePattern = 'solid';

  const lightEditorialBases = ['#ECEEF1', '#F5F0E1', '#F8F7F4', '#E8E3D5'];
  const darkEditorialBases = ['#14151B', '#111827', '#1C1626', '#0F1F24'];

  if (printStyle === 'brush-art') {
    // Crisp heather light grey or warm cream (like Image 2) or jet black for high contrast
    const pickLight = !p.includes('черн') && !p.includes('black') && !p.includes('темн');
    primaryHex = pickLight
      ? lightEditorialBases[Math.floor(Math.random() * lightEditorialBases.length)]
      : darkEditorialBases[Math.floor(Math.random() * darkEditorialBases.length)];
    secondaryHex = primaryHex;
    useGradient = false;
    pattern = 'solid';
  } else if (printStyle === 'vintage-poster') {
    // Warm cream / vintage off-white (like Image 3) or deep obsidian
    const pickCream = !p.includes('черн') && !p.includes('black');
    primaryHex = pickCream ? '#F5F0DF' : '#16161C';
    secondaryHex = primaryHex;
    useGradient = false;
    pattern = 'solid';
  } else if (printStyle === 'all-over') {
    // Deep matching base behind full-bleed all-over print (like Image 4)
    primaryHex = '#0D2638';
    secondaryHex = '#1E5B7A';
    useGradient = true;
    pattern = 'solid';
  } else {
    // Minimal emblem — stylish gradient or muted streetwear tone
    let hue = Math.floor(Math.random() * 360);
    if (p.includes('ocean') || p.includes('wave') || p.includes('blue')) hue = 204;
    else if (p.includes('dragon') || p.includes('fire') || p.includes('red')) hue = 352;
    else if (p.includes('cyber') || p.includes('neon') || p.includes('purple')) hue = 266;
    else if (p.includes('forest') || p.includes('green')) hue = 152;
    else if (p.includes('sunset') || p.includes('gold')) hue = 32;
    primaryHex = hslToHex(hue, 48, 18);
    secondaryHex = hslToHex((hue + 34) % 360, 60, 34);
    useGradient = true;
    pattern = 'aurora';
  }

  const isLightFabric =
    primaryHex.startsWith('#F') || primaryHex.startsWith('#E') || primaryHex.startsWith('#D');
  const contrastHex = isLightFabric ? '#18181E' : '#FAF7F2';
  const gradientAngle = [90, 135, 180][Math.floor(Math.random() * 3)];

  // 3. Fetch rich, style-appropriate artwork from Openverse (avoiding repeats!)
  let artworkUrl: string | null = null;
  if (!wantsNoPhoto) {
    const cleanTopic =
      english
        .replace(/\b(hoodie|shirt|print|draw|generate|make|create|with|on|all over|poster|vintage)\b/gi, '')
        .trim() || 'ocean wave';

    const styleQuerySuffix =
      printStyle === 'all-over'
        ? `${cleanTopic} texture pattern`
        : printStyle === 'brush-art'
          ? `${cleanTopic} painting illustration`
          : printStyle === 'vintage-poster'
            ? `${cleanTopic} vintage art`
            : `${cleanTopic} graphic art`;

    const tryQueries = [styleQuerySuffix, cleanTopic];
    for (const q of tryQueries) {
      try {
        const res = await fetch(
          `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20`
        );
        if (!res.ok) continue;
        const data = (await res.json()) as { results?: OpenverseImage[] };
        const valid = (data.results ?? []).filter(
          (item) => (item.thumbnail || item.url) && (item.thumbnail || item.url) !== lastPickedUrl
        );
        if (valid.length > 0) {
          const chosen = valid[Math.floor(Math.random() * Math.min(14, valid.length))];
          artworkUrl = chosen.thumbnail || chosen.url!;
          lastPickedUrl = artworkUrl;
          break;
        }
      } catch {
        // try next query
      }
    }
  }

  // 4. Creative, non-repetitive object layers (ZERO ugly sleeve diamonds!)
  const now = Date.now();
  let objects: HoodieObjectLayer[] = [];

  if (printStyle === 'vintage-poster') {
    // Expressive layered script/editorial typography right over the distressed poster (like Image 3!)
    const [line1, line2] = pickCreativePosterLines(p);
    objects = [
      {
        id: `ai-poster-${now}-1`,
        kind: 'text',
        content: line1,
        x: 50,
        y: 41,
        size: 30,
        rotation: -6,
        color: '#FAF7F0',
        fontStyle: 'script',
      },
      {
        id: `ai-poster-${now}-2`,
        kind: 'text',
        content: line2,
        x: 52,
        y: 55,
        size: 24,
        rotation: -4,
        color: '#FAF7F0',
        fontStyle: 'script',
      },
    ];
  } else if (printStyle === 'minimal-emblem') {
    const [line1] = pickCreativePosterLines(p);
    objects = [
      {
        id: `ai-min-${now}-1`,
        kind: 'text',
        content: line1.toUpperCase(),
        x: 50,
        y: 66,
        size: 13,
        rotation: 0,
        color: contrastHex,
        fontStyle: 'editorial',
      },
    ];
  }
  // For 'all-over' (Image 4) and 'brush-art' (Image 2), keep objects cleanly empty so the art shines!

  const styleLabels: Record<HoodiePrintStyle, string> = {
    'all-over': 'All-Over Print',
    'brush-art': 'Brush Art',
    'vintage-poster': 'Vintage Poster',
    'minimal-emblem': 'Minimal Edition',
  };

  const cleanTitle = userPrompt
    .trim()
    .slice(0, 28)
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    artworkUrl,
    printStyle,
    position,
    useGradient,
    primaryHex,
    secondaryHex,
    contrastHex,
    gradientAngle,
    pattern,
    objects,
    suggestedTitle: cleanTitle
      ? `${cleanTitle} — ${styleLabels[printStyle]}`
      : `Wavie ${styleLabels[printStyle]}`,
    provider: 'Fallback Stock Preview',
    needsApiKey,
  };
}
