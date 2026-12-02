function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

type PrintStyle = 'all-over' | 'brush-art' | 'vintage-poster' | 'minimal-emblem';

interface AiCreativeConcept {
  imagePrompt: string;
  fabricHex: string;
  printStyle: PrintStyle;
  suggestedTitle: string;
  position: 'front' | 'back';
  artDirectionNote: string;
}

function buildFallbackConcept(userPrompt: string): AiCreativeConcept {
  const p = userPrompt.toLowerCase();
  const wantsAllOver =
    p.includes('all over') || p.includes('всё худи') || p.includes('все худи') || p.includes('полностью');
  const wantsPoster = p.includes('постер') || p.includes('poster') || p.includes('винтаж');
  const printStyle: PrintStyle = wantsAllOver
    ? 'all-over'
    : wantsPoster
      ? 'vintage-poster'
      : 'brush-art';
  const fabricHex = wantsAllOver ? '#102230' : '#F4EFE2';

  return {
    imagePrompt:
      printStyle === 'all-over'
        ? `Seamless full-bleed all-over streetwear textile art pattern inspired by: ${userPrompt}. Rich painterly texture, dramatic depth, editorial fashion aesthetic, no text watermark, no border.`
        : `Original creative streetwear hoodie graphic illustration inspired by: ${userPrompt}. Artistic painterly brushstrokes and organic irregular edges isolated on a clean ${fabricHex} background, expressive modern fashion print, high detail, no mannequin, no hoodie mockup, no square frame.`,
    fabricHex,
    printStyle,
    suggestedTitle: `Wavie AI: ${userPrompt.trim().slice(0, 28)}`,
    position: p.includes('спин') || p.includes('back') ? 'back' : 'front',
    artDirectionNote: 'AI-invented original artwork',
  };
}

async function inventConceptWithGemini(
  apiKey: string,
  userPrompt: string
): Promise<AiCreativeConcept> {
  const fallback = buildFallbackConcept(userPrompt);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are an elite streetwear creative director inventing a 100% original hoodie design for the user's request: "${userPrompt}".
Be genuinely creative and varied! Decide freely whether this concept works best as:
- "all-over" (seamless dramatic artwork covering the entire hoodie fabric, sleeves, hood, body)
- "brush-art" (expressive painterly illustration with organic feathered/torn brushstroke edges on clean cream/heather/charcoal cotton)
- "vintage-poster" (distressed retro poster art with integrated hand-lettered typography inside the illustration)
- "minimal-emblem" (refined artistic centerpiece emblem)

Return ONLY valid JSON with these exact keys:
{
  "imagePrompt": "detailed English prompt for an AI image generator to draw ONLY the flat print artwork itself (never draw a hoodie, mannequin, or person; if brush-art or vintage-poster, blend edges smoothly into the fabricHex background; if vintage-poster, include stylish hand-lettered English text inside the art)",
  "fabricHex": "#HEX color of the hoodie cotton fabric that best complements the artwork (e.g. #F5F0E1 warm cream, #ECEEF1 heather light, #14151B obsidian, #0D2638 deep navy, etc.)",
  "printStyle": "all-over" | "brush-art" | "vintage-poster" | "minimal-emblem",
  "position": "front" | "back",
  "suggestedTitle": "short catchy English product name (max 34 chars)",
  "artDirectionNote": "1 concise sentence explaining your creative direction"
}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 1.0,
          },
        }),
      }
    );
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return fallback;
    const parsed = JSON.parse(rawText) as Partial<AiCreativeConcept>;
    return {
      imagePrompt: parsed.imagePrompt || fallback.imagePrompt,
      fabricHex:
        parsed.fabricHex && /^#[0-9A-Fa-f]{6}$/.test(parsed.fabricHex)
          ? parsed.fabricHex.toUpperCase()
          : fallback.fabricHex,
      printStyle:
        parsed.printStyle === 'all-over' ||
        parsed.printStyle === 'brush-art' ||
        parsed.printStyle === 'vintage-poster' ||
        parsed.printStyle === 'minimal-emblem'
          ? parsed.printStyle
          : fallback.printStyle,
      position: parsed.position === 'back' ? 'back' : 'front',
      suggestedTitle: parsed.suggestedTitle || fallback.suggestedTitle,
      artDirectionNote: parsed.artDirectionNote || fallback.artDirectionNote,
    };
  } catch {
    return fallback;
  }
}

async function generateImageWithGemini(
  apiKey: string,
  imagePrompt: string
): Promise<string | null> {
  const models = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: imagePrompt }] }],
            generationConfig: {
              responseModalities: ['IMAGE', 'TEXT'],
            },
          }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const imgPart = parts.find((p) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        const mime = imgPart.inlineData.mimeType || 'image/png';
        return `data:${mime};base64,${imgPart.inlineData.data}`;
      }
    } catch {
      // try next Gemini image model
    }
  }
  return null;
}

async function generateImageWithOpenAI(
  apiKey: string,
  imagePrompt: string
): Promise<string | null> {
  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-image-1',
        prompt: imagePrompt,
        size: '1024x1024',
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data.data?.[0];
    if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
    if (item?.url) return item.url;
    return null;
  } catch {
    return null;
  }
}

async function generateImageWithHuggingFace(
  token: string,
  imagePrompt: string
): Promise<string | null> {
  try {
    const res = await fetch(
      'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ inputs: imagePrompt }),
      }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return null;
    const buf = await res.arrayBuffer();
    return `data:${contentType};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: string;
      userApiKey?: string;
    };
    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return Response.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const userKey = String(body.userApiKey || '').trim();
    const geminiKey =
      (userKey.startsWith('AIza') ? userKey : '') ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      '';
    const openAiKey =
      (userKey.startsWith('sk-') ? userKey : '') || process.env.OPENAI_API_KEY || '';
    const hfToken =
      (userKey.startsWith('hf_') ? userKey : '') || process.env.HF_TOKEN || '';

    if (!geminiKey && !openAiKey && !hfToken) {
      return Response.json(
        {
          needsApiKey: true,
          error:
            'No Generative AI API key configured. Add GEMINI_API_KEY (free at aistudio.google.com), HF_TOKEN (free FLUX at huggingface.co), or OPENAI_API_KEY in Studio ⚙ AI Key or FinanceTracker/.env.local.',
        },
        { status: 400 }
      );
    }

    // 1. Invent original creative concept (style, fabric color, title, detailed art prompt)
    const concept = geminiKey
      ? await inventConceptWithGemini(geminiKey, prompt)
      : buildFallbackConcept(prompt);

    // 2. Generate brand-new original artwork image
    let artworkDataUrl: string | null = null;
    let provider = '';

    if (geminiKey) {
      artworkDataUrl = await generateImageWithGemini(geminiKey, concept.imagePrompt);
      if (artworkDataUrl) provider = 'Gemini Image AI';
    }
    if (!artworkDataUrl && openAiKey) {
      artworkDataUrl = await generateImageWithOpenAI(openAiKey, concept.imagePrompt);
      if (artworkDataUrl) provider = 'OpenAI gpt-image-1';
    }
    if (!artworkDataUrl && hfToken) {
      artworkDataUrl = await generateImageWithHuggingFace(hfToken, concept.imagePrompt);
      if (artworkDataUrl) provider = 'FLUX.1-schnell (HF)';
    }

    if (!artworkDataUrl) {
      return Response.json(
        {
          error:
            'AI image provider did not return an image. Check your API key quota/permissions and try again.',
        },
        { status: 502 }
      );
    }

    return Response.json({
      provider,
      artworkUrl: artworkDataUrl,
      fabricHex: concept.fabricHex,
      printStyle: concept.printStyle,
      position: concept.position,
      suggestedTitle: concept.suggestedTitle,
      artDirectionNote: concept.artDirectionNote,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'AI generation failed' },
      { status: 500 }
    );
  }
}
