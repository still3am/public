export const THEME_PALETTES = Object.freeze({
  light: ["Original", "Pearl Blue", "Soft Sage", "Warm Sand", "Lavender", "Rose Quartz", "Sea Glass", "Peach Cream", "Lemon Sorbet", "Ice Blue", "Lilac Mist", "Apricot", "Pistachio", "Cornflower", "Pink Guava"],
  dark: ["Original", "Midnight Blue", "Deep Forest", "Dark Cocoa", "Black Plum", "Black Cherry", "Deep Teal", "Burnt Amber", "Olive Night", "Storm Slate", "Indigo Ink", "Neon Orchid", "Petrol Blue", "Copper Ember", "Jade Night"],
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
