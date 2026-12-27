// Discovery alone never changes playback. Only the applied palette matters.
export function hiddenPlaybackPalette(palette){return !!palette&&palette!=='Original';}
// Palette choice affects blending only. The account switch controls motion.
export function playbackFlowAllowed(){return true;}
