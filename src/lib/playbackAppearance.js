// Discovery alone never changes playback. Only the applied palette matters.
export function hiddenPlaybackPalette(palette){return !!palette&&palette!=='Original';}
export function playbackFlowAllowed(palette){return !hiddenPlaybackPalette(palette);}
