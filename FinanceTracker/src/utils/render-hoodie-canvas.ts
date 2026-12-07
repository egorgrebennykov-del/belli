import { getWavieApiBase } from '@/services/api-base';
import {
  DrawStroke,
  getFontDef,
  HoodieImageLayer,
  HoodieObjectLayer,
  HoodiePattern,
  HoodiePrintStyle,
  StudioLayer,
} from '@/utils/ai-designer';

function loadBrowserImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let resolvedSrc = src;
    const apiBase = getWavieApiBase();
    const isExternalHttp = /^https?:\/\//i.test(src);
    const sameOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? src.startsWith(window.location.origin)
        : false;
    if (isExternalHttp && !sameOrigin && !src.startsWith(apiBase)) {
      resolvedSrc = `${apiBase}/api/proxy-image?url=${encodeURIComponent(src)}`;
    }

    const img = new window.Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolvedSrc;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function traceOrganicBrushPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const steps = 40;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const wobble =
      1 +
      0.06 * Math.sin(t * 7 + 0.5) +
      0.04 * Math.cos(t * 13 + 1.2) +
      0.025 * Math.sin(t * 19);
    const rx = w * 0.46 * wobble;
    const ry = h * 0.46 * wobble;
    const x = w / 2 + Math.cos(t) * rx;
    const y = h / 2 + Math.sin(t) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceGrungePosterPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const jag = (i: number, amp: number) => Math.sin(i * 3.7) * amp + Math.cos(i * 7.3) * (amp * 0.5);
  ctx.beginPath();
  const segs = 22;
  const pad = 8;
  for (let i = 0; i <= segs; i++) {
    const x = pad + (i / segs) * (w - pad * 2);
    const y = pad + jag(i, 4.5);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = 1; i <= segs; i++) {
    const x = w - pad + jag(i + 25, 5);
    const y = pad + (i / segs) * (h - pad * 2);
    ctx.lineTo(x, y);
  }
  for (let i = segs - 1; i >= 0; i--) {
    const x = pad + (i / segs) * (w - pad * 2);
    const y = h - pad + jag(i + 50, 4.5);
    ctx.lineTo(x, y);
  }
  for (let i = segs - 1; i >= 1; i--) {
    const x = pad + jag(i + 75, 5);
    const y = pad + (i / segs) * (h - pad * 2);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}

async function drawSingleImageLayer(
  ctx: CanvasRenderingContext2D,
  size: number,
  layer: HoodieImageLayer
) {
  const preferredSrc = layer.base64
    ? layer.base64.startsWith('data:')
      ? layer.base64
      : `data:image/png;base64,${layer.base64}`
    : layer.uri;
  const artImg = await loadBrowserImage(preferredSrc);
  if (!artImg) return;

  const opacity = Math.max(0.05, Math.min(1, layer.opacity ?? 1));
  const rotRad = ((layer.rotation ?? 0) * Math.PI) / 180;
  const style: HoodiePrintStyle = layer.maskStyle ?? 'raw';

  ctx.save();
  ctx.globalAlpha = opacity;

  if (style === 'all-over') {
    drawCoverImage(ctx, artImg, 0, 0, size, size);
  } else {
    const k = size / 600;
    const cx = (layer.x / 100) * size;
    const cy = (layer.y / 100) * size;
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);

    if (style === 'vintage-poster') {
      const pw = Math.round(188 * k * layer.scale);
      const ph = Math.round(256 * k * layer.scale);
      const artCanvas = document.createElement('canvas');
      artCanvas.width = pw;
      artCanvas.height = ph;
      const actx = artCanvas.getContext('2d');
      if (actx) {
        actx.imageSmoothingEnabled = true;
        actx.imageSmoothingQuality = 'high';
        actx.save();
        traceGrungePosterPath(actx, pw, ph);
        actx.clip();
        drawCoverImage(actx, artImg, 0, 0, pw, ph);
        actx.restore();
        ctx.drawImage(artCanvas, -pw / 2, -ph / 2, pw, ph);
      }
    } else if (style === 'brush-art') {
      const box = Math.round(220 * k * layer.scale);
      const artCanvas = document.createElement('canvas');
      artCanvas.width = box;
      artCanvas.height = box;
      const actx = artCanvas.getContext('2d');
      if (actx) {
        actx.imageSmoothingEnabled = true;
        actx.imageSmoothingQuality = 'high';
        actx.save();
        traceOrganicBrushPath(actx, box, box);
        actx.clip();
        drawCoverImage(actx, artImg, 0, 0, box, box);
        actx.restore();
        ctx.drawImage(artCanvas, -box / 2, -box / 2, box, box);
      }
    } else if (style === 'raw') {
      const box = Math.round(205 * k * layer.scale);
      drawCoverImage(ctx, artImg, -box / 2, -box / 2, box, box);
    } else {
      const box = Math.round(180 * k * layer.scale);
      const artCanvas = document.createElement('canvas');
      artCanvas.width = box;
      artCanvas.height = box;
      const actx = artCanvas.getContext('2d');
      if (actx) {
        actx.imageSmoothingEnabled = true;
        actx.imageSmoothingQuality = 'high';
        drawCoverImage(actx, artImg, 0, 0, box, box);
        actx.globalCompositeOperation = 'destination-in';
        const radial = actx.createRadialGradient(
          box / 2,
          box / 2,
          box * 0.28,
          box / 2,
          box / 2,
          box * 0.5
        );
        radial.addColorStop(0, 'rgba(0,0,0,1)');
        radial.addColorStop(0.7, 'rgba(0,0,0,0.92)');
        radial.addColorStop(1, 'rgba(0,0,0,0)');
        actx.fillStyle = radial;
        actx.fillRect(0, 0, box, box);
        ctx.drawImage(artCanvas, -box / 2, -box / 2, box, box);
      }
    }
  }
  ctx.restore();
}

function drawStrokeList(ctx: CanvasRenderingContext2D, size: number, strokes: DrawStroke[]) {
  for (const stroke of strokes) {
    if (stroke.points.length < 1) continue;
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pxWidth = Math.max(2, (stroke.width / 100) * size);
    ctx.lineWidth = pxWidth;

    if (stroke.style === 'airbrush') {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = pxWidth * 1.4;
    } else if (stroke.style === 'neon') {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = pxWidth * 2.2;
    }

    ctx.beginPath();
    const p0 = stroke.points[0];
    ctx.moveTo((p0.x / 100) * size, (p0.y / 100) * size);
    if (stroke.points.length === 1) {
      ctx.lineTo((p0.x / 100) * size + 0.1, (p0.y / 100) * size + 0.1);
    } else {
      for (let i = 1; i < stroke.points.length; i++) {
        const pt = stroke.points[i];
        ctx.lineTo((pt.x / 100) * size, (pt.y / 100) * size);
      }
    }
    ctx.stroke();

    if (stroke.style === 'neon') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, pxWidth * 0.38);
      ctx.shadowBlur = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSingleTextObject(ctx: CanvasRenderingContext2D, size: number, obj: HoodieObjectLayer) {
  ctx.save();
  const ox = (obj.x / 100) * size;
  const oy = (obj.y / 100) * size;
  ctx.translate(ox, oy);
  ctx.rotate((obj.rotation * Math.PI) / 180);

  const fontDef = getFontDef(obj.fontId);
  const k = size / 600;
  const px = Math.round(obj.size * 1.65 * k);
  const displayText =
    fontDef.uppercase && obj.kind === 'text' ? obj.content.toUpperCase() : obj.content;
  ctx.font = `${fontDef.fontStyle} ${fontDef.fontWeight} ${px}px ${fontDef.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (fontDef.neon) {
    ctx.shadowColor = obj.color;
    ctx.shadowBlur = 18 * k;
    ctx.fillStyle = obj.color;
    ctx.fillText(displayText, 0, 0);
    ctx.shadowBlur = 6 * k;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayText, 0, 0);
  } else if (fontDef.outline) {
    ctx.strokeStyle = obj.color;
    ctx.lineWidth = Math.max(2, px * 0.06);
    ctx.strokeText(displayText, 0, 0);
  } else {
    if (fontDef.id === 'editorial-italic' || fontDef.id === 'pacific-cursive') {
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 8 * k;
      ctx.shadowOffsetY = 3 * k;
    }
    ctx.fillStyle = obj.color;
    ctx.fillText(displayText, 0, 0);
  }
  ctx.restore();
}

export async function renderHoodieToPngBase64(params: {
  position: 'front' | 'back';
  colorMode: 'solid' | 'gradient';
  primaryHex: string;
  secondaryHex: string;
  gradientAngle: number;
  pattern: HoodiePattern;
  patternAccentHex: string;
  layers?: StudioLayer[];
  imageLayers?: HoodieImageLayer[];
  strokes?: DrawStroke[];
  objects?: HoodieObjectLayer[];
}): Promise<string | undefined> {
  if (process.env.EXPO_OS !== 'web' || typeof document === 'undefined') {
    return undefined;
  }

  const size = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Base Fill (Solid or Linear Gradient)
  if (params.colorMode === 'gradient') {
    const rad = ((params.gradientAngle - 90) * Math.PI) / 180;
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.65;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * r,
      cy - Math.sin(rad) * r,
      cx + Math.cos(rad) * r,
      cy + Math.sin(rad) * r
    );
    grad.addColorStop(0, params.primaryHex);
    grad.addColorStop(1, params.secondaryHex);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = params.primaryHex;
  }
  ctx.fillRect(0, 0, size, size);

  // 2. Smooth Fabric Texture
  if (params.pattern !== 'solid') {
    ctx.save();
    if (params.pattern === 'aurora' || params.pattern === 'acid') {
      ctx.globalAlpha = 0.28;
      const g1 = ctx.createRadialGradient(
        size * 0.28,
        size * 0.35,
        10,
        size * 0.28,
        size * 0.35,
        size * 0.45
      );
      g1.addColorStop(0, params.patternAccentHex);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, size, size);

      const g2 = ctx.createRadialGradient(
        size * 0.72,
        size * 0.68,
        10,
        size * 0.72,
        size * 0.68,
        size * 0.42
      );
      g2.addColorStop(0, params.patternAccentHex);
      g2.addColorStop(1, 'transparent');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, size, size);
    } else if (params.pattern === 'grid') {
      ctx.globalAlpha = 0.14;
      ctx.strokeStyle = params.patternAccentHex;
      ctx.lineWidth = 1;
      const step = size / 8;
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(size, i * step);
        ctx.stroke();
      }
    } else if (params.pattern === 'speckle') {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = params.patternAccentHex;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let row = 1; row <= 4; row++) {
        for (let col = 1; col <= 4; col++) {
          ctx.fillText('✦', (col * size) / 5, (row * size) / 5);
        }
      }
    }
    ctx.restore();
  }

  // 2.5. Realistic Fabric Folds, Seams & Drawstrings (underneath user prints/text/drawings)
  const shadeImg = await loadBrowserImage(
    params.position === 'front'
      ? '/mockups/hoodie-front-shade.png'
      : '/mockups/hoodie-back-shade.png'
  );
  if (shadeImg) {
    ctx.drawImage(shadeImg, 0, 0, size, size);
  }

  // 3. Render Unified Layers in EXACT bottom-to-top Z-Order ON TOP of drawstrings (skipping hidden layers)
  if (params.layers && params.layers.length > 0) {
    for (const layer of params.layers) {
      if (!layer.visible) continue;
      if (layer.kind === 'image') {
        await drawSingleImageLayer(ctx, size, layer.data);
      } else if (layer.kind === 'draw') {
        drawStrokeList(ctx, size, layer.strokes);
      } else if (layer.kind === 'text') {
        drawSingleTextObject(ctx, size, layer.data);
      }
    }
  } else {
    for (const layer of params.imageLayers ?? []) {
      await drawSingleImageLayer(ctx, size, layer);
    }
    drawStrokeList(ctx, size, params.strokes ?? []);
    for (const obj of params.objects ?? []) {
      drawSingleTextObject(ctx, size, obj);
    }
  }

  // 6. Inverted Cutout Mask (Clips everything strictly to the hoodie silhouette!)
  const cutoutImg = await loadBrowserImage(
    params.position === 'front'
      ? '/mockups/hoodie-front-cutout.png'
      : '/mockups/hoodie-back-cutout.png'
  );
  if (cutoutImg) {
    ctx.drawImage(cutoutImg, 0, 0, size, size);
  }

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}
