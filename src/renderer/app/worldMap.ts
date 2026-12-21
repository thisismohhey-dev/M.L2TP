/**
 * Generates a stylized dotted world map SVG for the hero background,
 * matching the signature aesthetic behind the power button.
 */
export function buildDottedWorldMapSvg(): string {
  // Compact stylized continent dot clusters (x: 0..380, y: 0..170)
  const clusters: Array<[number, number, number, number]> = [
    // North America
    [42, 34, 88, 72],
    [68, 72, 102, 92],
    // South America
    [98, 102, 134, 152],
    // Europe
    [172, 28, 224, 62],
    // Africa
    [176, 70, 232, 136],
    // Asia
    [228, 26, 332, 86],
    [260, 86, 314, 106],
    // Australia
    [296, 118, 344, 148],
  ];

  const dots: string[] = [];
  const step = 7;
  for (let y = 16; y <= 156; y += step) {
    for (let x = 20; x <= 360; x += step) {
      let inside = false;
      for (const [x1, y1, x2, y2] of clusters) {
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
          // Organic elliptical mask within cluster
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          const rx = (x2 - x1) / 2;
          const ry = (y2 - y1) / 2;
          const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (norm <= 1.05) {
            inside = true;
            break;
          }
        }
      }
      if (inside) {
        const distFromCenter = Math.hypot(x - 190, y - 85);
        const opacity = Math.max(0.12, Math.min(0.55, 0.58 - distFromCenter / 260)).toFixed(2);
        dots.push(`<circle cx="${x}" cy="${y}" r="1.35" fill="currentColor" opacity="${opacity}"/>`);
      }
    }
  }

  return `<svg viewBox="0 0 380 170" class="w-full h-full pointer-events-none select-none" xmlns="http://www.w3.org/2000/svg">${dots.join('')}</svg>`;
}
