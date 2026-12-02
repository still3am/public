export const THEME_PALETTES = Object.freeze({
  light: ["Original", "Pearl Blue", "Soft Sage", "Warm Sand", "Lavender"],
  dark: ["Original", "Midnight Blue", "Deep Forest", "Dark Cocoa", "Black Plum"],
});

export const THEME_PALETTE_KEYS = Object.freeze({
  light: "public-theme-light-palette",
  dark: "public-theme-dark-palette",
});

export function readThemePalette(mode, storage) {
  try {
    const value = storage.getItem(THEME_PALETTE_KEYS[mode]);
    return THEME_PALETTES[mode].includes(value) ? value : "Original";
  } catch {
    return "Original";
  }
}
