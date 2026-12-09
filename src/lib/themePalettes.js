export const THEME_PALETTES = Object.freeze({
  light: ["Original", "Pearl Blue", "Soft Sage", "Warm Sand", "Lavender", "Rose Quartz", "Sea Glass", "Peach Cream", "Lemon Sorbet", "Ice Blue", "Lilac Mist", "Apricot", "Pistachio", "Cornflower", "Pink Guava", "Mahogany", "Duck Egg Blue", "Royal Purple", "Candy Pink", "Crimson", "Grape", "Silver", "Periwinkle", "Electric Blue", "Pale Peach", "Spearmint", "Mulberry", "Cobalt", "Cherry Red", "Saffron", "Grass Green", "Rust", "Raspberry", "Celadon", "Maroon", "Sapphire", "Yuzu", "Porcelain Blue", "Papaya", "Tea Leaf", "Iris Smoke", "Poppy", "Tamarind", "Chalk Mint", "Arctic Sky", "Kiwi"],
  dark: ["Original", "Midnight Blue", "Deep Forest", "Dark Cocoa", "Black Plum", "Black Cherry", "Deep Teal", "Burnt Amber", "Olive Night", "Storm Slate", "Indigo Ink", "Neon Orchid", "Petrol Blue", "Copper Ember", "Jade Night", "Pine Green", "Electric Lime", "Ultramarine", "Pastel Purple", "Butter", "Seafoam", "Violet", "Fuchsia", "Magenta", "Plum", "Bubblegum Pink", "Pea Green", "Salmon", "Spruce", "Aquamarine", "Aubergine", "Eggshell", "Heather", "Watermelon", "Caramel", "Cerulean", "Malachite", "Gold Leaf", "Glacier", "Chili Oil", "Black Olive", "Blue Steel", "Hot Copper", "Imperial Purple", "Dragon Fruit", "Electric Jade"],
});

export const THEME_PALETTE_KEYS = Object.freeze({
  light: "public-theme-light-palette",
  dark: "public-theme-dark-palette",
});

export function themePaletteKey(mode, accountId) {
  const key = THEME_PALETTE_KEYS[mode];
  return accountId ? key + ":" + accountId : key;
}

export function readThemePalette(mode, storage, accountId) {
  try {
    const value = storage.getItem(themePaletteKey(mode, accountId));
    return THEME_PALETTES[mode].includes(value) ? value : "Original";
  } catch {
    return "Original";
  }
}

const seenDiscoveries = new Set();

const discoveryKey = accountId => "public-hidden-palettes-found:" + (accountId || "guest");

export function hasPaletteDiscovery(accountId) {
  const key = discoveryKey(accountId);
  if (seenDiscoveries.has(key)) return true;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function claimPaletteDiscovery(accountId) {
  if (hasPaletteDiscovery(accountId)) return false;
  const key = discoveryKey(accountId);
  seenDiscoveries.add(key);
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Keep the discovery once per session when browser storage is unavailable.
  }
  return true;
}
