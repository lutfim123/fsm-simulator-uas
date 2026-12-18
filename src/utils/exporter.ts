const SVG_NS = 'http://www.w3.org/2000/svg';

interface StandaloneSVGData {
  svgText: string;
  width: number;
  height: number;
}

function buildStandaloneSVG(svgElement: SVGSVGElement, bgColor: string): StandaloneSVGData | null {
  const viewport = svgElement.querySelector<SVGGElement>('.fsm-viewport');
  if (!viewport) return null;

  const bbox = viewport.getBBox();
  const pad = 28;
  const vx = bbox.x - pad;
  const vy = bbox.y - pad;
  const width = Math.max(240, Math.ceil(bbox.width + pad * 2));
  const height = Math.max(160, Math.ceil(bbox.height + pad * 2));

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${width} ${height}`);
  clone.removeAttribute('style');

  const oldGridBg = clone.querySelector('.fsm-grid-bg');
  if (oldGridBg) {
    oldGridBg.remove();
  }

  const clonedViewport = clone.querySelector('.fsm-viewport');
  if (clonedViewport) {
    clonedViewport.removeAttribute('transform');
  }

  const bgRect = document.createElementNS(SVG_NS, 'rect');
  bgRect.setAttribute('x', vx.toFixed(1));
  bgRect.setAttribute('y', vy.toFixed(1));
  bgRect.setAttribute('width', String(width));
  bgRect.setAttribute('height', String(height));
  bgRect.setAttribute('fill', bgColor || '#FFFFFF');

  const defs = clone.querySelector('defs');
  if (defs && defs.nextSibling) {
    clone.insertBefore(bgRect, defs.nextSibling);
  } else {
    clone.insertBefore(bgRect, clone.firstChild);
  }

  const serializer = new XMLSerializer();
  const xmlStr = serializer.serializeToString(clone);
  return {
    svgText: `<?xml version="1.0" encoding="UTF-8"?>\n${xmlStr}`,
    width,
    height
  };
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportSVG(
  svgElement: SVGSVGElement,
  bgColor: string,
  filename = 'fsm-diagram.svg'
): boolean {
  const data = buildStandaloneSVG(svgElement, bgColor);
  if (!data) return false;

  const blob = new Blob([data.svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function exportPNG(
  svgElement: SVGSVGElement,
  bgColor: string,
  filename = 'fsm-diagram.png'
): Promise<boolean> {
  const data = buildStandaloneSVG(svgElement, bgColor);
  if (!data) return Promise.resolve(false);

  const scale = 2;
  const svgDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data.svgText);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = data.width * scale;
      canvas.height = data.height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(false);
        return;
      }
      ctx.fillStyle = bgColor || '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(pngBlob);
        triggerDownload(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve(true);
      }, 'image/png');
    };
    img.onerror = () => resolve(false);
    img.src = svgDataUrl;
  });
}
