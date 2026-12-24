/** Microphone capture for Saaras. Browsers only allow it after a user gesture and an HTTPS/localhost origin. */

export interface Recorder {
  stop: () => void;
  /** Resolves with the recorded clip once stopped. */
  result: Promise<Blob>;
  /** Loudness right now, 0..1, for a level meter or silence detection. */
  level: () => number;
}

const MAX_MS = 28_000; // Saaras accepts up to 30 seconds per request

export async function startRecording(maxMs: number = MAX_MS): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
  );
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };

  // A parallel tap on the same stream feeds a loudness meter.
  let level = (): number => 0;
  try {
    const audio = new AudioContext();
    const source = audio.createMediaStreamSource(stream);
    const meter = audio.createAnalyser();
    meter.fftSize = 1024;
    const sample = new Float32Array(meter.fftSize);
    source.connect(meter);
    recorder.addEventListener('stop', () => void audio.close(), { once: true });
    level = () => {
      meter.getFloatTimeDomainData(sample);
      let sum = 0;
      for (let i = 0; i < sample.length; i++) sum += sample[i] * sample[i];
      return Math.min(1, Math.sqrt(sum / sample.length) * 6);
    };
  } catch {
    /* the meter is optional */
  }

  const result = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
    };
  });
  recorder.start(250);
  const timer = setTimeout(() => {
    if (recorder.state !== 'inactive') recorder.stop();
  }, maxMs);
  return {
    stop: () => {
      clearTimeout(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    },
    result,
    level,
  };
}
