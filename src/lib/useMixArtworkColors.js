import { useEffect, useState } from "react";

function sampleArtwork(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = () => resolve(null);
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 12;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, 12, 12);
        const pixels = context.getImageData(0, 0, 12, 12).data;
        let best = null;
        let score = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
          const spread = Math.max(...rgb) - Math.min(...rgb);
          if (pixels[i + 3] >= 200 && spread > score) {
            score = spread;
            best = rgb;
          }
        }
        resolve(best ? "#" + best.map((value) => value.toString(16).padStart(2, "0")).join("") : null);
      } catch {
        resolve(null);
      }
    };
    image.src = url;
  });
}

export function useMixArtworkColors(tracks, neutral) {
  const source = JSON.stringify([...new Set(tracks.map((track) => track.cover_art_url).filter(Boolean))].slice(0, 5));
  const [sample, setSample] = useState(null);
  useEffect(() => {
    let current = true;
    Promise.all(JSON.parse(source).map(sampleArtwork)).then((colors) => {
      if (current) setSample({ source, colors: colors.filter(Boolean) });
    });
    return () => { current = false; };
  }, [source]);
  if (sample?.source !== source || !sample.colors.length) return neutral;
  return [...sample.colors, ...neutral].slice(0, 5);
}
