export const MOOD_COLOURS = [
  { hex: '#ffffff', label: 'Crisp White' },
  { hex: '#fef3c7', label: 'Warm Amber' },
  { hex: '#dcfce7', label: 'Mint Sage' },
  { hex: '#dbeafe', label: 'Sky Mist' },
  { hex: '#fce7f3', label: 'Rose Quartz' },
  { hex: '#ede9fe', label: 'Lavender Haze' },
  { hex: '#ffedd5', label: 'Peach Glow' },
  { hex: '#f1f5f9', label: 'Cool Slate' },
  { hex: '#1e293b', label: 'Midnight Ink' },
];

/**
 * Parses #RGB or #RRGGBB into [r, g, b] (0-255).
 */
function parseHex(hex) {
  if (typeof hex !== 'string') return [255, 255, 255];
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [255, 255, 255];
}

/**
 * Returns true if the background hex colour is dark and requires light text.
 */
export function isDarkColour(hex) {
  const [r, g, b] = parseHex(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}
