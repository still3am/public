export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const LEGACY_BANDS = [60, 230, 910, 3600, 14000];
export const SOUND_PRESETS = {
  Flat: [0,0,0,0,0,0,0,0,0,0],
  Bass: [3,3,2,1,0,0,0,0,0,0],
  Clarity: [-1,-1,0,0,-1,1,2,2,1,0],
  Warm: [1,2,2,1,0,0,-1,-1,-1,-1],
};
export const DEFAULT_SOUND = { bands: EQ_BANDS.map(() => 0), louder: false, reduceVocals: false };

export function normalizeSound(value) {
  const clamp = gain => Number.isFinite(gain) ? Math.max(-6, Math.min(6, gain)) : 0;
  let bands = Array.isArray(value?.bands) ? value.bands : [];
  if (bands?.length === LEGACY_BANDS.length) {
    const old = bands.map(clamp);
    bands = EQ_BANDS.map(frequency => {
      if (frequency <= LEGACY_BANDS[0]) return old[0];
      const upper = LEGACY_BANDS.findIndex(f => f >= frequency);
      if (upper < 0) return old[old.length - 1];
      const weight = Math.log(frequency / LEGACY_BANDS[upper - 1]) / Math.log(LEGACY_BANDS[upper] / LEGACY_BANDS[upper - 1]);
      return Math.round((old[upper - 1] * (1 - weight) + old[upper] * weight) * 2) / 2;
    });
  }
  return {
    bands: EQ_BANDS.map((_, i) => clamp(bands?.[i])),
    louder: value?.louder === true,
    reduceVocals: value?.reduceVocals === true,
  };
}
export function readSound() {
  try { return normalizeSound(JSON.parse(localStorage.getItem('public:player_sound'))); }
  catch { return normalizeSound(null); }
}
export function soundActive(value) {
  return value.louder || value.reduceVocals || value.bands.some(gain => gain !== 0);
}
export function createSoundGraph(ctx) {
  const input = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain();
  const splitter = ctx.createChannelSplitter(2), merger = ctx.createChannelMerger(2);
  const inverse = ctx.createGain(), side = ctx.createGain(), opposite = ctx.createGain(), bass = ctx.createBiquadFilter();
  inverse.gain.value = -1;
  opposite.gain.value = -1;
  side.gain.value = .5;
  bass.type = 'lowpass'; bass.frequency.value = 180; bass.Q.value = .7;
  input.connect(dry); input.connect(splitter);
  splitter.connect(side, 0); splitter.connect(inverse, 1); inverse.connect(side);
  side.connect(merger, 0, 0); side.connect(opposite); opposite.connect(merger, 0, 1);
  input.connect(bass); bass.connect(wet); merger.connect(wet);
  const sum = ctx.createGain(); dry.connect(sum); wet.connect(sum);
  const filters = EQ_BANDS.map((frequency, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
    filter.frequency.value = frequency; filter.Q.value = .7;
    return filter;
  });
  let previous = sum;
  for (const filter of filters) { previous.connect(filter); previous = filter; }
  const headroom = ctx.createGain(), compressor = ctx.createDynamicsCompressor(), output = ctx.createGain();
  const limiter=ctx.createDynamicsCompressor();
  previous.connect(headroom); headroom.connect(compressor); compressor.connect(output); output.connect(limiter);
  function set(parameter, value, instant) {
    parameter.cancelScheduledValues(ctx.currentTime);
    if (instant) parameter.value = value;
    else parameter.setTargetAtTime(value, ctx.currentTime, .08);
  }
  let transitionActive=false,lastSettings=DEFAULT_SOUND;
  function apply(value, instant = false) {
    const settings = normalizeSound(value);
    lastSettings=settings;
    filters.forEach((filter, i) => set(filter.gain, settings.bands[i], instant));
    const boost = Math.max(0, ...settings.bands) * 1.5;
    set(headroom.gain, 10 ** (-boost / 20), instant);
    set(dry.gain, settings.reduceVocals ? 0 : 1, instant);
    set(wet.gain, settings.reduceVocals ? .8 : 0, instant);
    set(compressor.threshold, settings.louder ? -16 : 0, instant);
    set(compressor.knee, settings.louder ? 12 : 0, instant);
    set(compressor.ratio, settings.louder ? 3 : 1, instant);
    set(compressor.attack, .003, instant); set(compressor.release, .2, instant);
    set(output.gain, settings.louder ? 1.35 : 1, instant);
    const limitPeaks=soundActive(settings)||transitionActive;
    set(limiter.threshold, limitPeaks ? -1 : 0, instant);
    set(limiter.knee, 0, instant);set(limiter.ratio, limitPeaks ? 20 : 1, instant);
    set(limiter.attack, .001, instant);set(limiter.release, .12, instant);
  }
  apply(DEFAULT_SOUND, true);
  return { input, output:limiter, apply, setTransitionActive(active){transitionActive=active===true;apply(lastSettings);} };
}
