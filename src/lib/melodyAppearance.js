import { THEME_PALETTES } from "./themePalettes.js";

const modes = Object.keys(THEME_PALETTES);
const appearanceTerms = /\b(?:colou?r palettes?|pa(?:llet|lette|let)s?|appearance colou?rs?|theme colou?rs?|easter eggs?|hidden (?:colou?rs?|themes?|appearance|features?|options?)|secret (?:colou?rs?|themes?|appearance|features?|settings?))\b/;
const surprise = /^(?:surprise me with (?:a |the )?(?:new |different )?(?:colou?r|palette|theme)|(?:pick|choose|try|use|give me|set) (?:me )?(?:a |the )?(?:random|new|different) (?:colou?r|palette|theme))$/;
const publicAppearance = "You can switch between light and dark mode from Appearance in your Public settings.";
const suggestions = {
  light: ["Sea Glass", "Rose Quartz", "Electric Blue"],
  dark: ["Midnight Blue", "Deep Forest", "Neon Orchid"],
};
const colorAliases = {
  blue: ["Electric Blue", "Midnight Blue"], green: ["Soft Sage", "Deep Forest"],
  pink: ["Rose Quartz", "Bubblegum Pink"], purple: ["Lavender", "Neon Orchid"],
  red: ["Cherry Red", "Black Cherry"], orange: ["Papaya", "Burnt Amber"],
  yellow: ["Lemon Sorbet", "Gold Leaf"], teal: ["Sea Glass", "Deep Teal"],
};
const normalize = value => value.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();

function apply(mode, name, verb = "Switched to") {
  return { mode, name, reply: verb + " " + name + " in " + mode + " mode." };
}

export function melodyAppearance(command, { discovered, mode, palette, random = Math.random }) {
  const phrase = normalize(command);
  const change = /^(?:change|switch|set|apply|use|try|put|make)\b/.test(phrase);
  const lookup = /^(?:which|what|show|list|recommend|suggest|pick|choose|find|where|how|tell me)\b/.test(phrase);
  if (/^(?:play|queue|save|send|share|identify|find (?:the )?(?:song|track|album|artist))\b/.test(phrase)) return null;
  const themeRequest = /\b(?:theme|appearance)\b/.test(phrase);
  const paletteRequest = appearanceTerms.test(phrase);
  const randomRequest = surprise.test(phrase) || /\b(?:surprise|random)\b/.test(phrase) && paletteRequest;
  const reset = /^(?:reset|restore|clear) (?:my |the )?(?:palette|theme colou?r|appearance colou?r)s?$/.test(phrase)
    || /^(?:go back|switch back) to (?:the )?(?:original|default) (?:palette|colou?rs?)$/.test(phrase);
  const directName = change
    ? phrase.replace(/^(?:change|switch|set|apply|use|try|put|make) (?:my |the )?(?:(?:public|theme|appearance|palette) )?(?:(?:to|on) )?/, "")
    : "";
  const hasDirectName = modes.some(key => THEME_PALETTES[key].slice(1).some(name => normalize(name) === directName));
  const simpleColor = change && /\b(?:public|theme|appearance)\b/.test(phrase)
    && Object.hasOwn(colorAliases, phrase.split(" ").at(-1));
  if (!paletteRequest && !randomRequest && !reset && !hasDirectName && !simpleColor) return null;
  if (!discovered) return { reply: publicAppearance };

  const targetMode = /\b(?:in|for) (light|dark)(?: mode)?$/.exec(phrase)?.[1] || mode;
  if (reset) return apply(mode, "Original", "Restored");
  if (randomRequest) {
    const choices = THEME_PALETTES[targetMode].filter(name => name !== "Original" && name !== palette);
    return apply(targetMode, choices[Math.floor(random() * choices.length)], "I picked");
  }
  if (/\b(?:where|how).*(?:open|find|access|see|unlock|discover)\b/.test(phrase)) {
    return { reply: "Open the palette picker by holding Appearance in Settings, or hold the light or dark mode button in the desktop sidebar. You can also ask me for a color by name." };
  }
  if (change && (paletteRequest || hasDirectName || simpleColor || themeRequest)) {
    const target = (/(?:\bto |\b(?:apply|use|try) (?:(?:the|my) )?)(.+)$/.exec(phrase)?.[1] || directName)
      .replace(/\s+(?:in|for) (?:light|dark)(?: mode)?$/, "")
      .replace(/\s+(?:palette|theme)$/, "");
    if (Object.hasOwn(colorAliases, target)) return apply(targetMode, colorAliases[target][modes.indexOf(targetMode)]);
    const availableModes = [targetMode, ...modes.filter(key => key !== targetMode)];
    for (const key of availableModes) {
      const name = THEME_PALETTES[key].find(option => normalize(option) === target);
      if (name) return apply(key, name);
    }
    if (target && !/^(?:my |the )?(?:palette|theme|appearance)$/.test(target)) {
      return { reply: "I couldn’t match that palette. Try " + suggestions[targetMode].join(", ") + ", or ask me to pick one." };
    }
  }
  if (/\b(?:current|using|active|which palette (?:am i|is))\b/.test(phrase)) {
    return { reply: "You’re using " + palette + " in " + mode + " mode." };
  }
  if (lookup || paletteRequest) {
    return { reply: "My " + targetMode + " mode picks are " + suggestions[targetMode].join(", ") + ". Say a name to switch, or ask me to surprise you with a palette." };
  }
  return null;
}
