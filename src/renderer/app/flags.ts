export interface RegionMeta {
  code: string;
  label: string;
}

export const PRESET_REGIONS: RegionMeta[] = [
  { code: 'GB', label: 'United Kingdom' },
  { code: 'DE', label: 'Germany' },
  { code: 'NL', label: 'Netherlands' },
  { code: 'US', label: 'United States' },
  { code: 'CA', label: 'Canada' },
  { code: 'JP', label: 'Japan' },
  { code: 'NO', label: 'Norway' },
  { code: 'FR', label: 'France' },
  { code: 'FI', label: 'Finland' },
  { code: 'AU', label: 'Australia' },
  { code: 'TR', label: 'Turkey' },
  { code: 'SG', label: 'Singapore' },
  { code: 'SE', label: 'Sweden' },
  { code: 'CH', label: 'Switzerland' },
  { code: 'EU', label: 'Europe' },
];

export function renderFlagSvg(codeRaw: string, size = 36): string {
  const code = (codeRaw || '').trim().toUpperCase().slice(0, 2);
  const clipId = `fc-${code || 'xx'}-${Math.random().toString(36).slice(2, 7)}`;

  const innerByCode: Record<string, string> = {
    GB: `
      <rect width="36" height="36" fill="#012169"/>
      <path d="M0 0 L36 36 M36 0 L0 36" stroke="#fff" stroke-width="6"/>
      <path d="M0 0 L36 36 M36 0 L0 36" stroke="#C8102E" stroke-width="3"/>
      <path d="M18 0 V36 M0 18 H36" stroke="#fff" stroke-width="9"/>
      <path d="M18 0 V36 M0 18 H36" stroke="#C8102E" stroke-width="5"/>
    `,
    DE: `
      <rect width="36" height="12" y="0" fill="#111111"/>
      <rect width="36" height="12" y="12" fill="#DD0000"/>
      <rect width="36" height="12" y="24" fill="#FFCE00"/>
    `,
    NL: `
      <rect width="36" height="12" y="0" fill="#AE1C28"/>
      <rect width="36" height="12" y="12" fill="#FFFFFF"/>
      <rect width="36" height="12" y="24" fill="#21468B"/>
    `,
    US: `
      <rect width="36" height="36" fill="#B22234"/>
      <rect width="36" height="4" y="4" fill="#fff"/>
      <rect width="36" height="4" y="12" fill="#fff"/>
      <rect width="36" height="4" y="20" fill="#fff"/>
      <rect width="36" height="4" y="28" fill="#fff"/>
      <rect width="18" height="18" fill="#3C3B6E"/>
      <circle cx="5" cy="5" r="1.2" fill="#fff"/>
      <circle cx="11" cy="5" r="1.2" fill="#fff"/>
      <circle cx="8" cy="9" r="1.2" fill="#fff"/>
      <circle cx="5" cy="13" r="1.2" fill="#fff"/>
      <circle cx="11" cy="13" r="1.2" fill="#fff"/>
    `,
    CA: `
      <rect width="9" height="36" x="0" fill="#D80621"/>
      <rect width="18" height="36" x="9" fill="#FFFFFF"/>
      <rect width="9" height="36" x="27" fill="#D80621"/>
      <path d="M18 9 L20 15 L24 14 L21 19 L23 22 L19 21 L19 26 L17 26 L17 21 L13 22 L15 19 L12 14 L16 15 Z" fill="#D80621"/>
    `,
    JP: `
      <rect width="36" height="36" fill="#FFFFFF"/>
      <circle cx="18" cy="18" r="9" fill="#BC002D"/>
    `,
    NO: `
      <rect width="36" height="36" fill="#BA0C2F"/>
      <path d="M13 0 V36 M0 18 H36" stroke="#FFFFFF" stroke-width="8"/>
      <path d="M13 0 V36 M0 18 H36" stroke="#00205B" stroke-width="4"/>
    `,
    FR: `
      <rect width="12" height="36" x="0" fill="#002395"/>
      <rect width="12" height="36" x="12" fill="#FFFFFF"/>
      <rect width="12" height="36" x="24" fill="#ED2939"/>
    `,
    FI: `
      <rect width="36" height="36" fill="#FFFFFF"/>
      <path d="M13 0 V36 M0 18 H36" stroke="#003580" stroke-width="7"/>
    `,
    AU: `
      <rect width="36" height="36" fill="#012169"/>
      <path d="M0 0 L18 18 M18 0 L0 18" stroke="#fff" stroke-width="3"/>
      <path d="M9 0 V18 M0 9 H18" stroke="#fff" stroke-width="5"/>
      <path d="M9 0 V18 M0 9 H18" stroke="#C8102E" stroke-width="2.5"/>
      <circle cx="27" cy="12" r="2" fill="#fff"/>
      <circle cx="25" cy="24" r="2.2" fill="#fff"/>
      <circle cx="30" cy="20" r="1.5" fill="#fff"/>
    `,
    TR: `
      <rect width="36" height="36" fill="#E30A17"/>
      <circle cx="15" cy="18" r="7.5" fill="#fff"/>
      <circle cx="17.5" cy="18" r="6" fill="#E30A17"/>
      <circle cx="24" cy="18" r="2.3" fill="#fff"/>
    `,
    SG: `
      <rect width="36" height="18" y="0" fill="#EF3340"/>
      <rect width="36" height="18" y="18" fill="#FFFFFF"/>
      <circle cx="12" cy="9" r="5" fill="#fff"/>
      <circle cx="14" cy="9" r="4.2" fill="#EF3340"/>
    `,
    SE: `
      <rect width="36" height="36" fill="#006AA7"/>
      <path d="M13 0 V36 M0 18 H36" stroke="#FECC00" stroke-width="6"/>
    `,
    CH: `
      <rect width="36" height="36" fill="#D52B1E"/>
      <rect x="15" y="8" width="6" height="20" fill="#fff"/>
      <rect x="8" y="15" width="20" height="6" fill="#fff"/>
    `,
    EU: `
      <rect width="36" height="36" fill="#003399"/>
      <circle cx="18" cy="18" r="9.5" fill="none" stroke="#FFCC00" stroke-width="2.2" stroke-dasharray="2 3.2"/>
    `,
  };

  const content =
    innerByCode[code] ??
    `
      <defs>
        <linearGradient id="g-${clipId}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7B74FF"/>
          <stop offset="100%" stop-color="#2BB686"/>
        </linearGradient>
      </defs>
      <rect width="36" height="36" fill="url(#g-${clipId})"/>
      <text x="18" y="22.5" text-anchor="middle" fill="#ffffff" font-family="Inter, system-ui, sans-serif" font-size="12" font-weight="700">${code || 'VP'}</text>
    `;

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 36 36" class="rounded-full shrink-0" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="${clipId}">
          <circle cx="18" cy="18" r="18"/>
        </clipPath>
      </defs>
      <g clip-path="url(#${clipId})">${content}</g>
    </svg>
  `;
}

export function getRegionFullName(codeRaw: string): string {
  const code = (codeRaw || '').trim().toUpperCase();
  const found = PRESET_REGIONS.find((r) => r.code === code);
  return found ? found.label : codeRaw || 'Global L2TP';
}
