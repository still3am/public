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
  let deadline;
  let detach = () => {};
  let recorder;


  function draw(millis) {
    renderer.draw(4.6 + millis / 1000, palette.length, channels);
    context.drawImage(background, 0, 0, canvas.width, canvas.height);
    context.drawImage(overlay, 0, 0);
  }

  try {
    signal?.throwIfAborted();
    if (document.hidden) throw Error('Keep PUBLIC open while creating your Recap.');
    draw(0);
    stream = canvas.captureStream(30);
    const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(stream, { ...(mimeType ? {mimeType} : {}), videoBitsPerSecond:5_000_000 });

    return await new Promise((resolve, reject) => {
      const chunks = [];
      let settled = false;
      const stop = () => {
        if (recorder.state !== 'inactive') {
          try { recorder.stop(); } catch { /* A device may already have stopped. */ }
        }
      };
      const fail = error => {
        if (settled) return;
        settled = true;
        reject(error);
        stop();
      };
      const onAbort = () => fail(signal.reason || new DOMException('Export cancelled', 'AbortError'));
      const onVisibility = () => {
        if (document.hidden) fail(Error('Keep PUBLIC open while creating your Recap.'));
      };
      recorder.ondataavailable = event => { if (!settled && event.data.size) chunks.push(event.data); };
      recorder.onerror = () => fail(Error('Could not record the FLOW animation.'));
      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        const video = new Blob(chunks, {type:recorder.mimeType || chunks[0]?.type || mimeType});
        if (video.size) resolve(video);
        else reject(Error('The animated Recap was empty. Try again.'));
      };

      signal?.addEventListener('abort', onAbort, {once:true});
      document.addEventListener('visibilitychange', onVisibility);
      detach = () => {
        signal?.removeEventListener('abort', onAbort);
        document.removeEventListener('visibilitychange', onVisibility);
      };
      if (signal?.aborted) { onAbort(); return; }
      if (document.hidden) { onVisibility(); return; }
      recorder.start();
      // Animation frames can be suspended by mobile browsers. Never keep a
      // recorder, capture stream or GPU surface alive indefinitely.
      deadline = setTimeout(() => fail(Error('Recap creation took too long.')), 12000);

      const start = performance.now();
      const animate = now => {
        if (recorder.state !== 'recording') return;
        const elapsed = Math.min(5000, now - start);
        try {
          draw(elapsed);
        } catch (error) {
          fail(error);
          return;
        }
        if (elapsed < 5000) frame = requestAnimationFrame(animate);
        else stop();
      };
      frame = requestAnimationFrame(animate);
    });
  } finally {
    detach();
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch { /* Already stopped. */ }
    }
    stream?.getTracks().forEach(track => track.stop());
    renderer.dispose();
  }
}
