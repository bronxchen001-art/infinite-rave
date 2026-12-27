// Offline, stereo 16-bit PCM. No MediaRecorder codec support or microphone required.
(() => {
  const registrations = new WeakMap();
  const processorName = 'infinite-rave-recorder';

  function wavHeader(rate, frames) {
    const bytes = new ArrayBuffer(44);
    const view = new DataView(bytes);
    const tag = (at, name) => {
      for (let i = 0; i < name.length; i++) view.setUint8(at + i, name.charCodeAt(i));
    };
    tag(0, 'RIFF');
    view.setUint32(4, 36 + frames * 4, true);
    tag(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    tag(36, 'data');
    view.setUint32(40, frames * 4, true);
    return bytes;
  }

  // Shared by the worklet and legacy callback. Keep memory bounded even if
  // the main thread is throttled in the background for the entire recording.
  class Encoder {
    constructor(frames, send) {
      this.remaining = frames;
      this.send = send;
      this.used = 0;
    }
    pcm(sample) {
      return Math.round(Math.max(-32768, Math.min(32767, sample * 32768)));
    }
    push(left, right = left, count) {
      const length = Math.min(count, this.remaining);
      for (let i = 0; i < length; i++) {
        if (!this.used) this.block = new DataView(new ArrayBuffer(8192));
        this.block.setInt16(this.used, left ? this.pcm(left[i]) : 0, true);
        this.block.setInt16(this.used + 2, right ? this.pcm(right[i]) : 0, true);
        this.used += 4;
        if (this.used === this.block.byteLength) {
          this.send(this.block.buffer);
          this.used = 0;
        }
      }
      this.remaining -= length;
      if (!this.remaining) this.finish();
      return this.remaining > 0;
    }
    finish() {
      if (!this.send) return;
      this.remaining = 0;
      if (this.used) this.send(this.block.buffer.slice(0, this.used));
      this.send(null);
      this.send = null;
    }
  }

  async function register(ctx) {
    const code = `
      ${Encoder.toString()}
      registerProcessor('${processorName}', class extends AudioWorkletProcessor {
        constructor(options) {
          super();
          this.encoder = new Encoder(options.processorOptions.frames, bytes =>
            this.port.postMessage(bytes, bytes ? [bytes] : []));
          this.port.onmessage = () => this.encoder.finish();
        }
        process(inputs, outputs) {
          return this.encoder.push(inputs[0][0], inputs[0][1], outputs[0][0].length);
        }
      });`;
    // Chromium rejects blob:null worklets from local HTML files.
    if (location.protocol === 'file:') {
      return ctx.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(code));
    }
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    try { await ctx.audioWorklet.addModule(url); }
    finally { URL.revokeObjectURL(url); }
  }

  window.RaveRecorder = class RaveRecorder {
    constructor(ctx, sourceNode, onLimit, rolling = false) {
      this.rolling = rolling;
      this.ctx = ctx;
      this.source = sourceNode;
      this.onLimit = onLimit;
      this.frames = 0;
    }

    get seconds() { return this.frames / this.ctx.sampleRate; }

    async start() {
      if (this.stopping) await this.stopping;
      if (this.ready) throw new Error('Recording already in progress');
      this.frames = 0;
      this.chunks = [];
      this.ready = this.connect();
      try { await this.ready; }
      catch (error) {
        this.disconnect();
        throw error;
      }
    }

    async connect() {
      const ctx = this.ctx;
      const frames = this.rolling ? Number.MAX_SAFE_INTEGER : Math.round(600 * ctx.sampleRate);
      const receive = bytes => {
        if (bytes) {
          this.chunks.push(bytes);
          this.frames += bytes.byteLength / 4;
          if (this.rolling && this.frames - 2048 >= ctx.sampleRate * 60) {
            this.frames -= this.chunks.shift().byteLength / 4;
          }
        } else {
          this.ended = true;
          this.resolveFlush?.();
          if (this.frames === frames && !this.stopping) this.onLimit?.();
        }
      };
      this.ended = false;
      if (ctx.audioWorklet && window.AudioWorkletNode) {
        try {
          if (!registrations.has(ctx)) registrations.set(ctx, register(ctx));
          await registrations.get(ctx);
          this.node = new AudioWorkletNode(ctx, processorName, {
            channelCount: 2, channelCountMode: 'explicit',
            outputChannelCount: [1], processorOptions: { frames }
          });
          this.node.port.onmessage = event => receive(event.data);
        } catch {
          // Site policy or browser restrictions may disallow dynamic modules.
        }
      }
      if (!this.node) {
        const encoder = new Encoder(frames, receive);
        this.node = ctx.createScriptProcessor(2048, 2, 1);
        this.node.onaudioprocess = ({ inputBuffer: input }) =>
          encoder.push(input.getChannelData(0), input.getChannelData(1), input.length);
      }
      // Both processors leave their output silent. This side branch never
      // modifies the original signal path, even during setup and teardown.
      this.source.connect(this.node);
      this.node.connect(ctx.destination);
    }

    snapshot(seconds) {
      const count = Math.min(this.frames, Math.floor(this.ctx.sampleRate * seconds));
      if (!count) return null;
      const data = new Blob(this.chunks).slice((this.frames - count) * 4);
      return new Blob([wavHeader(this.ctx.sampleRate,count), data],{type:'audio/wav'});
    }

    async stop() {
      if (!this.ready) throw new Error('No active recording');
      if (this.stopping) return this.stopping;
      this.stopping = this.ready.then(async () => {
        if (this.node.port && !this.ended) {
          await new Promise(resolve => {
            // A suspended or closed context may never acknowledge a flush.
            const timer = setTimeout(resolve, 500);
            this.resolveFlush = () => { clearTimeout(timer); resolve(); };
            this.node.port.postMessage('finish');
          });
        }
        return new Blob([wavHeader(this.ctx.sampleRate, this.frames), ...this.chunks],
          { type: 'audio/wav' });
      }).finally(() => this.disconnect());
      return this.stopping;
    }

    disconnect() {
      if (this.node) {
        try { this.source.disconnect(this.node); } catch { /* already detached */ }
        this.node.disconnect();
        if (this.node.port) {
          this.node.port.onmessage = null;
          this.node.port.close();
        } else this.node.onaudioprocess = null;
      }
      this.node = this.chunks = this.ready = this.stopping = this.resolveFlush = null;
    }
  };
})();
