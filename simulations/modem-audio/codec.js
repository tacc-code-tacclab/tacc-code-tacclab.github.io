// Speex NB submode 8, 4 kbit/s. Local browser build, see speex/LICENSE-*.txt.
const VoiceCodec = (() => {
  'use strict';
  const RATE = 8000, SAMPLES = 160, BYTES = 10, MAX_FRAMES = 6000;
  let init;

  // Share one WebAssembly module, but never reuse a message's predictor state.
  function load() {
    if (!init) {
      init = import('./speex/index.js').then(async api => {
        const module = await api.createSpeexModule();
        return {api, moduleFactory: () => module};
      }).catch(() => {
        init = undefined;
        throw new Error('Impossibile caricare il codec vocale. Ricarica la pagina e riprova.');
      });
    }
    return init;
  }

  // Remove DC and low-frequency rumble, then anti-alias before downsampling.
  // Cache one set of windowed-sinc coefficients per fractional sample offset.
  function downsample(pcm, rate) {
    if (!(pcm instanceof Float32Array) || !Number.isInteger(rate) ||
        rate < RATE || rate > 192000 || !pcm.length || pcm.length > rate * 120) {
      throw new Error('Registrazione non valida. Registra fino a 2 minuti.');
    }
    const input = new Float32Array(pcm.length);
    const pole = Math.exp(-2 * Math.PI * 80 / rate);
    let hp = 0, prev = pcm[0];
    for (let i = 0; i < pcm.length; i++) {
      const x = pcm[i];
      if (!Number.isFinite(x)) throw new Error('Campioni audio non validi.');
      hp = pole * (hp + x - prev);
      input[i] = hp;
      prev = x;
    }

    const count = Math.ceil(pcm.length * RATE / rate);
    const samples = new Float32Array(Math.ceil(count / SAMPLES) * SAMPLES);
    const radius = Math.ceil(rate / 750), band = 2 * 3350 / rate;
    const filters = new Map();
    let peak = 0, energy = 0;
    for (let i = 0; i < count; i++) {
      const index = Math.floor(i * rate / RATE);
      const phase = i * rate % RATE;
      let kernel = filters.get(phase);
      if (!kernel) {
        kernel = new Float32Array(radius * 2 + 1);
        for (let k = -radius; k <= radius; k++) {
          const t = k - phase / RATE;
          if (Math.abs(t) >= radius) continue;
          const sinc = t === 0 ? band : Math.sin(Math.PI * band * t) / (Math.PI * t);
          kernel[k + radius] = sinc * (0.5 + 0.5 * Math.cos(Math.PI * t / radius));
        }
        filters.set(phase, kernel);
      }
      let y = 0;
      const start = Math.max(0, index - radius), end = Math.min(input.length, index + radius + 1);
      for (let j = start; j < end; j++) y += input[j] * kernel[j - index + radius];
      samples[i] = y;
      peak = Math.max(peak, Math.abs(y));
      energy += y * y;
    }
    const rms = Math.sqrt(energy / count);
    if (!Number.isFinite(rms) || rms < 0.00015 || peak < 0.0006) {
      throw new Error('Voce troppo debole. Avvicinati al microfono e riprova.');
    }
    const gain = Math.min(0.9 / peak, 0.14 / rms);
    for (let i = 0; i < count; i++) samples[i] *= gain;
    return samples;
  }

  async function encode(pcm, rate) {
    const samples = downsample(pcm, rate);
    const {api, moduleFactory} = await load();
    let encoder;
    try {
      encoder = await api.SpeexEncoder.create({
        moduleFactory, sampleRate: RATE, quality: 1, complexity: 5, vbr: false
      });
      if (encoder.frameSize !== SAMPLES) throw new Error();
      const out = new Uint8Array(samples.length / SAMPLES * BYTES);
      for (let i = 0; i < samples.length; i += SAMPLES) {
        const frame = encoder.encode(samples.subarray(i, i + SAMPLES));
        if (frame.length !== BYTES || (frame[0] >>> 3) !== 8) throw new Error();
        out.set(frame, i / SAMPLES * BYTES);
      }
      return out;
    } catch {
      throw new Error('Non riesco a comprimere la voce. Registra di nuovo.');
    } finally {
      encoder?.close();
    }
  }

  async function decode(bytes) {
    if (!(bytes instanceof Uint8Array) || !bytes.length ||
        bytes.length % BYTES || bytes.length > MAX_FRAMES * BYTES) {
      throw new Error('Lunghezza del messaggio vocale non valida.');
    }
    const data = new Uint8Array(bytes);
    for (let i = 0; i < data.length; i += BYTES) {
      if ((data[i] >>> 3) !== 8) throw new Error('Formato del messaggio vocale non valido.');
    }
    const {api, moduleFactory} = await load();
    let decoder;
    try {
      decoder = await api.SpeexDecoder.create({moduleFactory, sampleRate: RATE});
      if (decoder.frameSize !== SAMPLES) throw new Error();
      const out = new Float32Array(data.length / BYTES * SAMPLES);
      for (let i = 0; i < data.length; i += BYTES) {
        const samples = decoder.decode(data.subarray(i, i + BYTES));
        if (samples.length !== SAMPLES) throw new Error();
        out.set(samples, i / BYTES * SAMPLES);
      }
      return out;
    } catch {
      throw new Error('Non riesco a decodificare la voce. Ripeti la trasmissione.');
    } finally {
      decoder?.close();
    }
  }

  return {load, encode, decode};
})();
