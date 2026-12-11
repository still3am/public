export const DEFAULT_PURE = { enabled: false };

const DEFAULT_TUNING = { bass_boost_db: 0.9, presence_boost_db: 1.2, peak_control: 0.6 };
const NOMINAL_SIGNAL = { level: 0.14, peak: 0.55 };
const METER_SIZE = 2048;
const limit = (value, max) => Math.max(0, Math.min(max, value));

export function normalizePure(value) {
  return { enabled: value?.enabled === true };
}

export function readPure() {
  try {
    return normalizePure(JSON.parse(localStorage.getItem("public:player_pure")));
  } catch {
    return { ...DEFAULT_PURE };
  }
}

function normalizeTuning(value) {
  const read = (key, max) => Number.isFinite(value?.[key]) ? limit(value[key], max) : DEFAULT_TUNING[key];
  return {
    bass_boost_db: read("bass_boost_db", 1.5),
    presence_boost_db: read("presence_boost_db", 1.5),
    peak_control: read("peak_control", 1),
  };
}

export function pureParameters(settings, signal = NOMINAL_SIGNAL, tuning) {
  const enabled = settings?.enabled === true;
  const profile = normalizeTuning(tuning);
  const level = Number.isFinite(signal?.level) ? signal.level : NOMINAL_SIGNAL.level;
  const peak = Number.isFinite(signal?.peak) ? signal.peak : NOMINAL_SIGNAL.peak;
  const density = limit((level - 0.12) / 0.24, 1);
  const peaks = limit((peak - 0.55) / 0.4, 1);
  const pressure = Math.max(density, peaks);
  const bass = enabled ? profile.bass_boost_db * (1 - 0.75 * pressure) : 0;
  // Ease presence on already bright recordings; never add extra boost from analysis.
  const brightness = Number.isFinite(signal?.brightnessHz) ? limit((signal.brightnessHz - 2600) / 3400, 1) : 0;
  const presence = enabled ? profile.presence_boost_db * (1 - 0.5 * pressure) * (1 - 0.5 * brightness) : 0;
  const air = presence * 0.2 * (1 - pressure);
  const mud = presence ? -0.55 * presence : 0;
  const control = enabled ? profile.peak_control : 0;
  return {
    bass, presence, air, mud,
    headroom: 10 ** (-(bass + presence + air) / 20),
    threshold: control ? -control * (8 + 6 * peaks) : 0,
    knee: 8 * control,
    ratio: 1 + control * (0.25 + 0.65 * peaks),
    attack: 0.006,
    release: 0.3,
  };
}

function target(parameter, value, time, instant) {
  if (instant) {
    parameter.value = value;
    return;
  }
  parameter.cancelScheduledValues(time);
  parameter.setTargetAtTime(value, time, 0.12);
}

// Keep one serial path so enabling and bypassing PURE do not mix delayed dry and wet signals.
export function createPureGraph(ctx, initialTuning) {
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 90;
  const mud = ctx.createBiquadFilter();
  mud.type = "peaking";
  mud.frequency.value = 350;
  mud.Q.value = 0.7;
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2600;
  presence.Q.value = 0.7;
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 9000;
  const headroom = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();

  bass.connect(mud);
  mud.connect(presence);
  presence.connect(air);
  air.connect(headroom);
  headroom.connect(compressor);

  const meter = ctx.createAnalyser?.();
  if (meter) {
    meter.fftSize = METER_SIZE;
    meter.connect(bass);
  }

  const filters = { bass, mud, presence, air };
  const samples = new Float32Array(METER_SIZE);
  let tuning = initialTuning;
  let enabled = false;
  let signal = NOMINAL_SIGNAL;

  function update(instant = false) {
    const parameters = pureParameters({ enabled }, signal, tuning);
    const time = ctx.currentTime;
    for (const [key, filter] of Object.entries(filters)) {
      target(filter.gain, parameters[key], time, instant);
    }
    target(headroom.gain, parameters.headroom, time, instant);
    for (const key of ["threshold", "knee", "ratio", "attack", "release"]) {
      target(compressor[key], parameters[key], time, instant);
    }
  }

  function apply(settings, instant = false) {
    const wasEnabled = enabled;
    enabled = settings?.enabled === true;
    if (!enabled || !wasEnabled) signal = NOMINAL_SIGNAL;
    update(instant);
  }

  function setTuning(value) {
    tuning = value;
    if (enabled) update();
  }

  function measure() {
    if (!enabled || !meter?.getFloatTimeDomainData) return;
    meter.getFloatTimeDomainData(samples);
    let sum = 0;
    let peak = 0;
    for (const sample of samples) {
      sum += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
    analyze({ level: Math.sqrt(sum / samples.length), peak });
  }

  function analyze(features) {
    if (!enabled || !Number.isFinite(features?.level) || !Number.isFinite(features?.peak) || features.level < 0.002) return;
    const { level, peak } = features;
    const peakWeight = peak > signal.peak ? 0.5 : 0.08;
    signal = {
      level: signal.level + (level - signal.level) * 0.16,
      peak: signal.peak + (peak - signal.peak) * peakWeight,
      ...(Number.isFinite(features.brightnessHz) ? { brightnessHz: (signal.brightnessHz ?? features.brightnessHz) + (features.brightnessHz - (signal.brightnessHz ?? features.brightnessHz)) * .12 } : {}),
    };
    update();
  }

  function resetSignal(){signal=NOMINAL_SIGNAL;if(enabled)update();}
  apply(DEFAULT_PURE, true);
  return { input: meter || bass, output: compressor, apply, setTuning, measure, analyze, resetSignal };
}
