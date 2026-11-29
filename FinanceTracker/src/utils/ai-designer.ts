import { HoodiePattern } from '@/app/(tabs)/studio';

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
  primaryHex: string;
  secondaryHex: string;
  contrastHex: string;
  pattern: HoodiePattern;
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
  let sat = 52;
  let light = 18;
  let pattern: HoodiePattern = 'solid';

  let hash = 0;
  for (let i = 0; i < p.length; i++) {
    hash = (hash * 31 + p.charCodeAt(i)) & 0xffff;
  }

  if (p.includes('dragon') || p.includes('fire') || p.includes('red') || p.includes('car')) {
    hue = 352;
    sat = 60;
    light = 18;
  } else if (p.includes('ocean') || p.includes('blue') || p.includes('wave')) {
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
  } else if (p.includes('pink') || p.includes('flower') || p.includes('anime')) {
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

  if (p.includes('grid') || p.includes('сетк')) pattern = 'grid';
  else if (p.includes('star') || p.includes('звезд')) pattern = 'speckle';
  else if (p.includes('acid') || p.includes('кислот')) pattern = 'acid';
  else if (p.includes('aurora') || p.includes('градиент') || p.includes('узор')) pattern = 'aurora';

  const primaryHex = hslToHex(hue, sat, light);
  const secondaryHex = hslToHex((hue + 38) % 360, Math.min(85, sat + 15), Math.min(60, light + 24));
  const contrastHex = hslToHex((hue + 180) % 360, 70, 52);

  let artworkUrl: string | null = null;

  if (!wantsNoPhoto) {
    const cleanQ =
      english
        .replace(/\b(hoodie|shirt|print|draw|generate|make|create|with|on)\b/gi, '')
        .trim() || 'streetwear art';

    const res = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=15`
    );
    if (!res.ok) {
      throw new Error(`Image search error (${res.status})`);
    }
    const data = (await res.json()) as { results?: OpenverseImage[] };
    const valid = (data.results ?? []).filter((item) => item.thumbnail || item.url);
    if (valid.length === 0) {
      throw new Error(`No artwork found for "${cleanQ}". Try another description.`);
    }
    const chosen = valid[Math.floor(Math.random() * Math.min(8, valid.length))];
    artworkUrl = chosen.thumbnail || chosen.url!;
  }

  const cleanTitle = userPrompt
    .trim()
    .slice(0, 36)
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    artworkUrl,
    primaryHex,
    secondaryHex,
    contrastHex,
    pattern,
    suggestedTitle: cleanTitle ? `Wavie AI: ${cleanTitle}` : 'Wavie AI Custom Hoodie',
  };
}
