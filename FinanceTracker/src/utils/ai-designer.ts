export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';

export interface HoodieObjectLayer {
  id: string;
  kind: 'text' | 'symbol';
  content: string;
  x: number; // 0..100 (% of hoodie canvas width)
  y: number; // 0..100 (% of hoodie canvas height)
  size: number; // px font size (12..48)
  rotation: number; // degrees (-45..45)
  color: string;
}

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
  [/ор[её]л|птиц[а-я]*/gi, 'eagle bird'],
  [/зме[яию]+/gi, 'snake'],
  [/акул[а-я]*/gi, 'shark'],
  [/череп[а-я]*/gi, 'skull'],
  [/скелет[а-я]*/gi, 'skeleton'],
  [/огон[ь]|огнен[а-я]*|плам[яени]+/gi, 'fire flame'],
  [/вод[аыу]|океан[а-я]*|волн[а-я]*|мор[ея]/gi, 'ocean wave'],
  [/космос[а-я]*|галактик[а-я]*|звезд[а-я]*|планет[а-я]*/gi, 'space galaxy'],
  [/аниме/gi, 'anime'],
  [/робот[а-я]*/gi, 'robot'],
  [/цвет[ыок]+|роз[аыу]|сакур[а-я]*/gi, 'flower blossom'],
  [/гор[аы]|лес[а-я]*|природ[а-я]*|дерев[оья]+/gi, 'mountain forest'],
  [/молни[яию]+|гроз[аы]/gi, 'lightning'],
  [/ангел[а-я]*|крыл[ья]+/gi, 'angel wings'],
  [/демон[а-я]*/gi, 'demon'],
  [/солнц[еа]|закат[а-я]*/gi, 'sunset'],
  [/лун[аыу]/gi, 'moon'],
  [/город[а-я]*|ноч[ьи]/gi, 'night city'],
  [/музык[а-я]*|гитар[а-я]*/gi, 'electric guitar'],
  [/деньг[и]|доллар[а-я]*/gi, 'money'],
  [/сердц[еа]|любов[ьи]/gi, 'heart'],
  [/корон[а-я]*/gi, 'crown'],
  [/меч[а-я]*|катан[а-я]*/gi, 'katana sword'],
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

export async function generateAiHoodieDesign(userPrompt: string): Promise<{
  artworkUrl: string | null;
  useGradient: boolean;
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  gradientAngle: number;
  pattern: HoodiePattern;
  objects: HoodieObjectLayer[];
  suggestedTitle: string;
}> {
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

  let hue = 258;
  let sat = 58;
  let light = 18;
  let secondaryOffset = 42;
  let pattern: HoodiePattern = 'aurora';
  let emblem = '✦';
  let sleeveTag = 'WAVIE';

  let hash = 0;
  for (let i = 0; i < p.length; i++) {
    hash = (hash * 31 + p.charCodeAt(i)) & 0xffff;
  }

  if (p.includes('dragon') || p.includes('fire') || p.includes('red') || p.includes('demon')) {
    hue = 352;
    sat = 68;
    light = 20;
    secondaryOffset = 32;
    pattern = 'acid';
    emblem = '✴';
    sleeveTag = 'DRGN';
  } else if (p.includes('car') || p.includes('motorcycle') || p.includes('speed')) {
    hue = 225;
    sat = 62;
    light = 16;
    secondaryOffset = 140;
    pattern = 'grid';
    emblem = '///';
    sleeveTag = 'TURBO';
  } else if (p.includes('ocean') || p.includes('blue') || p.includes('wave') || p.includes('ice')) {
    hue = 206;
    sat = 65;
    light = 22;
    secondaryOffset = 28;
    pattern = 'aurora';
    emblem = '◈';
    sleeveTag = 'WAVE';
  } else if (p.includes('cyber') || p.includes('neon') || p.includes('purple')) {
    hue = 268;
    sat = 72;
    light = 22;
    secondaryOffset = 52;
    pattern = 'grid';
    emblem = '❖';
    sleeveTag = 'CYBER';
  } else if (p.includes('forest') || p.includes('green') || p.includes('snake')) {
    hue = 152;
    sat = 58;
    light = 18;
    secondaryOffset = 36;
    pattern = 'speckle';
    emblem = '✦';
    sleeveTag = 'WILD';
  } else if (p.includes('gold') || p.includes('sun') || p.includes('tiger') || p.includes('lion')) {
    hue = 34;
    sat = 70;
    light = 24;
    secondaryOffset = 22;
    pattern = 'speckle';
    emblem = '✧';
    sleeveTag = 'GOLD';
  } else if (p.includes('pink') || p.includes('flower') || p.includes('anime')) {
    hue = 326;
    sat = 60;
    light = 28;
    secondaryOffset = 38;
    pattern = 'aurora';
    emblem = '✕';
    sleeveTag = 'TOKYO';
  } else if (p.includes('space') || p.includes('moon') || p.includes('star')) {
    hue = 248;
    sat = 64;
    light = 14;
    secondaryOffset = 45;
    pattern = 'speckle';
    emblem = '☉';
    sleeveTag = 'COSMO';
  } else if (p.includes('white') || p.includes('minimal') || p.includes('angel')) {
    hue = 240;
    sat = 12;
    light = 90;
    secondaryOffset = 20;
    pattern = 'solid';
    emblem = '✦';
    sleeveTag = 'PURE';
  } else {
    hue = hash % 360;
  }

  if (p.includes('grid') || p.includes('сетк')) pattern = 'grid';
  else if (p.includes('star') || p.includes('звезд')) pattern = 'speckle';
  else if (p.includes('acid') || p.includes('кислот')) pattern = 'acid';
  else if (p.includes('solid') || p.includes('однотон')) pattern = 'solid';

  const primaryHex = hslToHex(hue, sat, light);
  const secondaryHex = hslToHex(
    (hue + secondaryOffset) % 360,
    Math.min(88, sat + 14),
    Math.min(54, light + 22)
  );
  const contrastHex = light > 60 ? '#181622' : '#FAF7F2';
  const gradientAngle = 135;

  let artworkUrl: string | null = null;
  if (!wantsNoPhoto) {
    const cleanQ =
      english
        .replace(/\b(hoodie|shirt|print|draw|generate|make|create|with|on)\b/gi, '')
        .trim() || 'streetwear art';

    const res = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=15`
    );
    if (res.ok) {
      const data = (await res.json()) as { results?: OpenverseImage[] };
      const valid = (data.results ?? []).filter((item) => item.thumbnail || item.url);
      if (valid.length > 0) {
        const chosen = valid[Math.floor(Math.random() * Math.min(8, valid.length))];
        artworkUrl = chosen.thumbnail || chosen.url!;
      }
    }
  }

  // AI places matching streetwear accents across sleeves, hood, and lower pocket!
  const now = Date.now();
  const objects: HoodieObjectLayer[] = [
    {
      id: `ai-obj-${now}-1`,
      kind: 'symbol',
      content: emblem,
      x: 18, // centered on left sleeve
      y: 55,
      size: 18,
      rotation: -22,
      color: contrastHex,
    },
    {
      id: `ai-obj-${now}-2`,
      kind: 'symbol',
      content: emblem,
      x: 82, // centered on right sleeve
      y: 55,
      size: 18,
      rotation: 22,
      color: contrastHex,
    },
    {
      id: `ai-obj-${now}-3`,
      kind: 'text',
      content: sleeveTag,
      x: 50, // lower pocket branding
      y: 74,
      size: 13,
      rotation: 0,
      color: contrastHex,
    },
  ];

  const cleanTitle = userPrompt
    .trim()
    .slice(0, 36)
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    artworkUrl,
    useGradient: !p.includes('однотон') && !p.includes('solid'),
    primaryHex,
    secondaryHex,
    contrastHex,
    gradientAngle,
    pattern,
    objects,
    suggestedTitle: cleanTitle ? `Wavie AI: ${cleanTitle}` : 'Wavie AI Custom Hoodie',
  };
}
