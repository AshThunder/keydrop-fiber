/**
 * Pure TypeScript 24-bit Stereo PCM WAV Synthesizer
 * Generates a musical, studio-textured 124 BPM dark analog modular bass & percussion loop
 * (4 bars / 7.74s, F minor) for the "Obsidian Modular" Keydrop asset.
 * Zero external audio dependencies; deterministic and fast (< 60ms).
 */

const SAMPLE_RATE = 44100;
const CHANNELS = 2;
const BITS_PER_SAMPLE = 24;
const BPM = 124;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Deterministic PRNG (Mulberry32) for crisp percussion noise bursts */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft analog tape saturation */
function softClip(x: number): number {
  return Math.tanh(x * 1.15) * 0.92;
}

export function synthesizeObsidianModularWav(): Buffer {
  const secondsPerBeat = 60 / BPM;
  const totalBeats = 16; // 4 bars of 4/4 at 124 BPM (~7.742 seconds)
  const totalSeconds = totalBeats * secondsPerBeat;
  const totalSamples = Math.floor(totalSeconds * SAMPLE_RATE);
  const stepDuration = secondsPerBeat / 4; // 16th-note grid (64 steps)

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const rng = createRng(0x4b445250); // "KDRP"

  // 16-step F-minor Berlin/Jakarta underground modular bass pattern (MIDI notes, 0 = rest)
  // F1=29, G#1=32, A#1=34, C2=36, D#2=39, F2=41
  const bassPattern = [
    29, 0, 29, 41, 0, 29, 36, 0,
    29, 0, 32, 34, 0, 36, 39, 36,
    29, 0, 29, 41, 0, 34, 36, 0,
    32, 0, 34, 36, 41, 39, 36, 34,
  ];

  // Atmospheric arpeggio plucks (F minor 9: F3=53, G3=55, Ab3=56, C4=60, Eb4=63, G4=67)
  const arpPattern = [
    53, 60, 63, 67, 63, 60, 56, 60,
    55, 60, 63, 65, 63, 60, 56, 55,
  ];

  // State-variable low-pass filter state for analog bass (L/R slight detune)
  let bassLpL = 0;
  let bassBpL = 0;
  let bassLpR = 0;
  let bassBpR = 0;
  let bassPhaseL = 0;
  let bassPhaseR = 0;
  let subPhase = 0;

  let arpPhaseL = 0;
  let arpPhaseR = 0;
  let padPhase1 = 0;
  let padPhase2 = 0;
  let padPhase3 = 0;

  // Stereo dotted-eighth delay line for arp & snare atmosphere
  const delaySamplesL = Math.floor(stepDuration * 3 * SAMPLE_RATE);
  const delaySamplesR = Math.floor(stepDuration * 2 * SAMPLE_RATE);
  const delayBufL = new Float32Array(delaySamplesL);
  const delayBufR = new Float32Array(delaySamplesR);
  let delayIdxL = 0;
  let delayIdxR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const beatPos = t / secondsPerBeat;
    const stepFloat = t / stepDuration;
    const stepIndex = Math.floor(stepFloat);
    const stepTime = (stepFloat - stepIndex) * stepDuration;
    const stepIn16 = stepIndex % 16;
    const stepIn32 = stepIndex % 32;
    const barProgress = beatPos / totalBeats; // 0..1 macro filter sweep

    // 1. Deep 909-inspired analog kick on every quarter note (steps 0, 4, 8, 12)
    let kick = 0;
    if (stepIn16 % 4 === 0 || (stepIndex === 62)) {
      const kickEnv = Math.exp(-stepTime * 11.5);
      const pitchEnv = 44 + 135 * Math.exp(-stepTime * 38);
      const click = Math.exp(-stepTime * 220) * 0.35;
      kick = (Math.sin(2 * Math.PI * pitchEnv * stepTime) * kickEnv + click) * 0.62;
    }

    // Sidechain ducking envelope driven by quarter-note beat
    const beatTime = (beatPos - Math.floor(beatPos)) * secondsPerBeat;
    const sidechain = 0.28 + 0.72 * (1 - Math.exp(-beatTime * 14));

    // 2. Resonant dual-oscillator analog modular bass
    const bassNote = bassPattern[stepIn32];
    let bassL = 0;
    let bassR = 0;
    if (bassNote > 0) {
      const freq = midiToFreq(bassNote);
      bassPhaseL = (bassPhaseL + (freq * 0.9985) / SAMPLE_RATE) % 1;
      bassPhaseR = (bassPhaseR + (freq * 1.0015) / SAMPLE_RATE) % 1;
      subPhase = (subPhase + freq / SAMPLE_RATE) % 1;

      const sawL = 2 * bassPhaseL - 1 + 0.35 * (bassPhaseL < 0.32 ? 1 : -1);
      const sawR = 2 * bassPhaseR - 1 + 0.35 * (bassPhaseR < 0.32 ? 1 : -1);
      const sub = Math.sin(2 * Math.PI * subPhase) * 0.55;

      const ampEnv = Math.min(1, stepTime * 250) * Math.exp(-stepTime * 9.2);
      const filterSweep = 0.12 + 0.22 * Math.sin(barProgress * Math.PI) + 0.38 * Math.exp(-stepTime * 18);
      const f = Math.min(0.45, filterSweep);
      const q = 0.38;

      bassLpL += f * bassBpL;
      const hpL = sawL - bassLpL - q * bassBpL;
      bassBpL += f * hpL;

      bassLpR += f * bassBpR;
      const hpR = sawR - bassLpR - q * bassBpR;
      bassBpR += f * hpR;

      bassL = (bassLpL * 0.55 + sub * 0.45) * ampEnv * sidechain * 0.6;
      bassR = (bassLpR * 0.55 + sub * 0.45) * ampEnv * sidechain * 0.6;
    }

    // 3. Crisp modular percussion (closed/open hats + metallic clap on 2 & 4)
    const white = rng() * 2 - 1;
    let hatL = 0;
    let hatR = 0;
    if (stepIn16 % 2 === 1) {
      const isOpen = stepIn16 === 2 || stepIn16 === 10 || stepIn16 === 14;
      const decay = isOpen ? 16 : 65;
      const hatEnv = Math.exp(-stepTime * decay);
      const metal =
        Math.sin(2 * Math.PI * 5230 * t) * 0.35 +
        Math.sin(2 * Math.PI * 7810 * t) * 0.25 +
        white * 0.65;
      const pan = stepIn16 % 4 === 1 ? 0.32 : 0.68;
      hatL = metal * hatEnv * 0.14 * (1 - pan);
      hatR = metal * hatEnv * 0.14 * pan;
    }

    let clap = 0;
    if (stepIn16 === 4 || stepIn16 === 12) {
      const burst =
        Math.exp(-stepTime * 34) +
        (stepTime > 0.011 ? Math.exp(-(stepTime - 0.011) * 28) * 0.7 : 0);
      clap = (white * 0.75 + Math.sin(2 * Math.PI * 1180 * t) * 0.2) * burst * 0.22;
    }

    // 4. Shimmering stereo modular FM pluck arpeggio
    const arpMidi = arpPattern[stepIn16];
    const arpFreq = midiToFreq(arpMidi);
    arpPhaseL = (arpPhaseL + (arpFreq * 0.999) / SAMPLE_RATE) % 1;
    arpPhaseR = (arpPhaseR + (arpFreq * 1.001) / SAMPLE_RATE) % 1;
    const arpEnv = Math.min(1, stepTime * 300) * Math.exp(-stepTime * 15);
    const fmMod = Math.sin(2 * Math.PI * arpFreq * 2 * t) * (1.8 * arpEnv);
    const arpDryL = Math.sin(2 * Math.PI * arpPhaseL + fmMod) * arpEnv * 0.18 * sidechain;
    const arpDryR = Math.sin(2 * Math.PI * arpPhaseR + fmMod) * arpEnv * 0.18 * sidechain;

    const wetL = delayBufL[delayIdxL];
    const wetR = delayBufR[delayIdxR];
    delayBufL[delayIdxL] = arpDryL + clap * 0.2 + wetR * 0.38;
    delayBufR[delayIdxR] = arpDryR + clap * 0.2 + wetL * 0.35;
    delayIdxL = (delayIdxL + 1) % delaySamplesL;
    delayIdxR = (delayIdxR + 1) % delaySamplesR;

    // 5. Subtle obsidian Fm9 dark chord pad underneath
    padPhase1 = (padPhase1 + midiToFreq(41) / SAMPLE_RATE) % 1;
    padPhase2 = (padPhase2 + midiToFreq(48) / SAMPLE_RATE) % 1;
    padPhase3 = (padPhase3 + midiToFreq(51) / SAMPLE_RATE) % 1;
    const padLfo = 0.65 + 0.35 * Math.sin(2 * Math.PI * (t / totalSeconds));
    const pad =
      (Math.sin(2 * Math.PI * padPhase1) +
        Math.sin(2 * Math.PI * padPhase2) * 0.7 +
        Math.sin(2 * Math.PI * padPhase3) * 0.6) *
      0.045 *
      padLfo *
      sidechain;

    // Master mix + gentle loop crossfade at start/end for seamless looping
    let fade = 1;
    if (i < 220) fade = i / 220;
    else if (i > totalSamples - 220) fade = (totalSamples - i) / 220;

    left[i] = softClip((kick + bassL + hatL + clap * 0.9 + arpDryL + wetL * 0.55 + pad) * fade);
    right[i] = softClip((kick + bassR + hatR + clap * 1.1 + arpDryR + wetR * 0.55 + pad) * fade);
  }

  // Encode standard 24-bit Stereo PCM WAV buffer
  const bytesPerSample = BITS_PER_SAMPLE / 8; // 3
  const blockAlign = CHANNELS * bytesPerSample; // 6
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = totalSamples * blockAlign;
  const headerSize = 44;
  const wav = Buffer.allocUnsafe(headerSize + dataSize);

  wav.write("RIFF", 0, "ascii");
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write("WAVE", 8, "ascii");
  wav.write("fmt ", 12, "ascii");
  wav.writeUInt32LE(16, 16); // PCM fmt chunk size
  wav.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  wav.writeUInt16LE(CHANNELS, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(byteRate, 28);
  wav.writeUInt16LE(blockAlign, 32);
  wav.writeUInt16LE(BITS_PER_SAMPLE, 34);
  wav.write("data", 36, "ascii");
  wav.writeUInt32LE(dataSize, 40);

  let offset = headerSize;
  const maxInt24 = 8388607; // 2^23 - 1
  for (let i = 0; i < totalSamples; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    const sR = Math.max(-1, Math.min(1, right[i]));
    const intL = Math.round(sL * maxInt24);
    const intR = Math.round(sR * maxInt24);

    // 24-bit signed little-endian
    wav[offset] = intL & 0xff;
    wav[offset + 1] = (intL >> 8) & 0xff;
    wav[offset + 2] = (intL >> 16) & 0xff;

    wav[offset + 3] = intR & 0xff;
    wav[offset + 4] = (intR >> 8) & 0xff;
    wav[offset + 5] = (intR >> 16) & 0xff;

    offset += 6;
  }

  return wav;
}
