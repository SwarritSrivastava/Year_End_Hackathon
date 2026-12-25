import type { AsyncAudioInterface } from "@sarvam/voice-agents-sdk/browser";

export function cancelableTutorAudio(
  audio: AsyncAudioInterface,
  onReady?: () => void,
  onError?: (error: unknown) => void,
): AsyncAudioInterface {
  let closed = false;
  let stopping: Promise<void> | undefined;
  const release = () => audio.stop().catch(() => {});

  return {
    async start(send) {
      if (closed) return;
      try {
        await audio.start(async (data, frames) => {
          if (!closed) await send(data, frames);
        });
      } catch (error) {
        if (!closed) {
          closed = true;
          stopping ??= release();
          onError?.(error);
          return;
        }
      }
      if (closed) {
        await stopping;
        // Permission can be granted after the first stop has released the audio contexts.
        await release();
      } else {
        onReady?.();
      }
    },
    stop() {
      closed = true;
      return stopping ??= release();
    },
    async output(data, sampleRate) {
      if (!closed) await audio.output(data, sampleRate);
    },
    interrupt() {
      if (!closed) audio.interrupt();
    },
  };
}
