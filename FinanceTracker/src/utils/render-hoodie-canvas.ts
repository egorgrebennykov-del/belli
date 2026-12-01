import { HoodieObjectLayer, HoodiePattern } from '@/utils/ai-designer';

function loadBrowserImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderHoodieToPngBase64(params: {
  position: 'front' | 'back';
  colorMode: 'solid' | 'gradient';
  primaryHex: string;
  secondaryHex: string;
  gradientAngle: number;
  pattern: HoodiePattern;
  patternAccentHex: string;
  artUrl: string | null;
  artX: number;
  artY: number;
  artScale: number;
  objects: HoodieObjectLayer[];
}): Promise<string | undefined> {
  if (process.env.EXPO_OS !== 'web' || typeof document === 'undefined') {
    return undefined;
  }

  const size = 600;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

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
      const g1 = ctx.createRadialGradient(size * 0.28, size * 0.35, 10, size * 0.28, size * 0.35, size * 0.45);
      g1.addColorStop(0, params.patternAccentHex);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, size, size);

      const g2 = ctx.createRadialGradient(size * 0.72, size * 0.68, 10, size * 0.72, size * 0.68, size * 0.42);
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

  // 3. Artwork Photo Print with Soft Radial Feather Mask (Zero hard square edges!)
  if (params.artUrl) {
    const artImg = await loadBrowserImage(params.artUrl);
    if (artImg) {
      const box = Math.round(205 * params.artScale);
      const ax = (params.artX / 100) * size - box / 2;
      const ay = (params.artY / 100) * size - box / 2;

      const artCanvas = document.createElement('canvas');
      artCanvas.width = box;
      artCanvas.height = box;
      const actx = artCanvas.getContext('2d');
      if (actx) {
        actx.drawImage(artImg, 0, 0, box, box);
        actx.globalCompositeOperation = 'destination-in';
        const radial = actx.createRadialGradient(
          box / 2,
          box / 2,
          box * 0.24,
          box / 2,
          box / 2,
          box * 0.5
        );
        radial.addColorStop(0, 'rgba(0,0,0,1)');
        radial.addColorStop(0.62, 'rgba(0,0,0,0.92)');
        radial.addColorStop(1, 'rgba(0,0,0,0)');
        actx.fillStyle = radial;
        actx.fillRect(0, 0, box, box);
        ctx.drawImage(artCanvas, ax, ay, box, box);
      }
    }
  }

  // 4. All-Over Text & Symbol Objects
  for (const obj of params.objects) {
    ctx.save();
    const ox = (obj.x / 100) * size;
    const oy = (obj.y / 100) * size;
    ctx.translate(ox, oy);
    ctx.rotate((obj.rotation * Math.PI) / 180);
    ctx.fillStyle = obj.color;
    ctx.font = `900 ${Math.round(obj.size * 1.95)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(obj.content, 0, 0);
    ctx.restore();
  }

  // 5. Inverted Cutout Mask (Clips everything strictly to the hoodie silhouette!)
  const cutoutImg = await loadBrowserImage(
    params.position === 'front'
      ? '/mockups/hoodie-front-cutout.png'
      : '/mockups/hoodie-back-cutout.png'
  );
  if (cutoutImg) {
    ctx.drawImage(cutoutImg, 12, 12, size - 24, size - 24);
  }

  // 6. Realistic Fabric Folds & Shadows
  const shadeImg = await loadBrowserImage(
    params.position === 'front'
      ? '/mockups/hoodie-front-shade.png'
      : '/mockups/hoodie-back-shade.png'
  );
  if (shadeImg) {
    ctx.drawImage(shadeImg, 12, 12, size - 24, size - 24);
  }

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}
