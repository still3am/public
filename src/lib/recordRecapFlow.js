import {createFlowRenderer, flowChannels, paletteOf} from './flowRenderer.js';

const types = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export async function recordRecapFlow(overlay, colors, signal) {
  const canvas = document.createElement('canvas');
  if (!canvas.captureStream || !globalThis.MediaRecorder) {
    throw Error('This browser cannot export animated Recaps.');
  }

  canvas.width = overlay.width;
  canvas.height = overlay.height;
  const context = canvas.getContext('2d', {alpha:false});
  const background = document.createElement('canvas');
  background.width = canvas.width / 2;
  background.height = canvas.height / 2;
  const palette = paletteOf(colors);
  const channels = flowChannels(palette);
  const renderer = createFlowRenderer(background);
  let stream;
  let frame;

  function draw(millis) {
    renderer.draw(4.6 + millis / 1000, palette.length, channels);
    context.drawImage(background, 0, 0, canvas.width, canvas.height);
    context.drawImage(overlay, 0, 0);
  }

  try {
    signal?.throwIfAborted();
    draw(0);
    stream = canvas.captureStream(30);
    const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, {mimeType, videoBitsPerSecond:5_000_000});

    return await new Promise((resolve, reject) => {
      const chunks = [];
      const onAbort = () => {
        if (recorder.state !== 'inactive') recorder.stop();
        reject(signal.reason);
      };
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(Error('Could not record the FLOW animation.'));
      recorder.onstop = () => {
        const video = new Blob(chunks, {type:recorder.mimeType || chunks[0]?.type || mimeType});
        if (video.size) resolve(video);
        else reject(Error('The animated Recap was empty. Try again.'));
      };

      recorder.start();
      signal?.addEventListener('abort', onAbort, {once:true});
      recorder.addEventListener('stop', () => signal?.removeEventListener('abort', onAbort), {once:true});

      const start = performance.now();
      const animate = now => {
        if (recorder.state !== 'recording') return;
        const elapsed = Math.min(5000, now - start);
        try {
          draw(elapsed);
        } catch (error) {
          recorder.stop();
          reject(error);
          return;
        }
        if (elapsed < 5000) frame = requestAnimationFrame(animate);
        else recorder.stop();
      };
      frame = requestAnimationFrame(animate);
    });
  } finally {
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    renderer.dispose();
  }
}
