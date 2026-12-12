// Deal all ten forms before repeating, with independent motion for each surface.
export const FLOW_VARIANTS = [
  "Double curl", "Silk waves", "Orbital rings", "Crossing folds", "Deep spiral",
  "Braided ribbons", "Liquid cells", "Folding fan", "Diagonal drift", "Petal swirl",
];
let remaining = [];
let serial = 0;
let previousVariant = -1;
export function createFlowIdentity() {
  if (!remaining.length) {
    remaining = FLOW_VARIANTS.map((_, index) => index);
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    if (remaining.at(-1) === previousVariant) {
      [remaining[0], remaining[9]] = [remaining[9], remaining[0]];
    }
  }
  previousVariant = remaining.pop();
  return {
    variant: previousVariant,
    rotation: Math.random() * Math.PI * 2,
    variation: .88 + Math.random() * .24,
    phase: (++serial * 2.399963 + Math.random()) % 180,
    rate: .92 + Math.random() * .16,
    direction: Math.random() < .5 ? -1 : 1,
  };
}
