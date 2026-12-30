export interface Take {
  url: string;
  seconds: number;
}

/** 錄一段自己的聲音，只留在記憶體裡。onLevel 每 60 毫秒回報一次音量，0 到 1。 */
export async function record(onLevel: (level: number) => void): Promise<{ stop: () => Promise<Take>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const audio = new AudioContext();
  const meter = audio.createAnalyser();
  audio.createMediaStreamSource(stream).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(samples);
    onLevel(Math.min(1, Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length) * 5));
  }, 60);
  const recorder = new MediaRecorder(stream);
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => parts.push(data);
  const startedAt = performance.now();
  recorder.start();
  const release = () => {
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    void audio.close();
  };
  return {
    stop: () => new Promise((done) => {
      const seconds = (performance.now() - startedAt) / 1000;
      recorder.onstop = () => done({ url: URL.createObjectURL(new Blob(parts, { type: recorder.mimeType })), seconds });
      recorder.stop();
      release();
    }),
    cancel: () => {
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}
