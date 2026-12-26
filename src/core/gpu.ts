import type * as THREE from 'three';
import { GPU_WAIT } from '../data/tuning';

let channel: MessageChannel | null = null;
const queue: (() => void)[] = [];

/** Run in a task of its own, as soon as possible. A timer would do, but a tab in the background gets one a second. */
function soon(f: () => void): void {
  if (typeof MessageChannel === 'undefined') return void setTimeout(f);
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => queue.shift()?.();
  }
  queue.push(f);
  channel.port2.postMessage(0);
}

/**
 * Resolves once the graphics card has finished everything asked of it so far. Drawing calls return at once and the work
 * is done later; the page only finds out by asking for a result, which holds it until the answer comes. This asks in a
 * way that does not hold the page, so a loading card keeps moving while a slow card or a software renderer catches up.
 * Gives up after a limit, and where the browser cannot say, so start-up can never wait for ever.
 */
export function gpuIdle(r: Pick<THREE.WebGLRenderer, 'getContext'> | null): Promise<void> {
  const gl = r?.getContext?.() as WebGL2RenderingContext | undefined;
  const sync = gl?.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!gl || !sync) return Promise.resolve();
  gl.flush();
  const from = performance.now();
  return new Promise((done) => {
    const check = (): void => {
      const waited = performance.now() - from;
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && waited < GPU_WAIT.limitMs && !gl.isContextLost()) {
        if (waited < GPU_WAIT.eagerMs) soon(check);
        else setTimeout(check, GPU_WAIT.pollMs);
        return;
      }
      gl.deleteSync(sync);
      done();
    };
    soon(check);
  });
}
