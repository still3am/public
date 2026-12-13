import "csstype";

declare module "csstype" {
  interface Properties {
    "--tilt"?: string | number;
    "--recap-hue"?: string | number;
    "--word-delay"?: string | number;
    "--level"?: string | number;
    "--moment-photo"?: string | number;
    "--genre-hue"?: string | number;
    "--song-menu-default-size"?: string | number;
    "--upload-progress"?: string | number;
    "--artist-tone"?: string | number;
    "--foreground"?: string;
    "--background"?: string;
    "--card"?: string;
    "--muted-foreground"?: string;
    "--border"?: string;
    "--text-travel"?: string | number;
    "--text-duration"?: string | number;
    "--text-play"?: string | number;
    "--pure-fill"?: string | number;
    "--mix-tint"?: string | number;
    "--note-tail"?: string | number;
    "--note-shadow"?: string | number;
    "--release-surface"?: string | number;
    "--release-color-one"?: string | number;
    "--release-color-two"?: string | number;
    "--release-color-three"?: string | number;
  }
}

declare global {
  interface Window {
    webkitSpeechRecognition?: Window["SpeechRecognition"];
    webkitAudioContext?: typeof AudioContext;
  }
  interface MediaDevices {
    selectAudioOutput?: (options?: { deviceId?: string }) => Promise<MediaDeviceInfo>;
  }
}

// React 18 forwards the empty string as a present HTML boolean attribute.
declare module "react" {
  interface HTMLAttributes<T> {
    inert?: "";
  }
}
