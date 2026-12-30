import * as Comlink from 'comlink';
import type { Engine } from '../workers/engine.worker';

let remote: Comlink.Remote<Engine> | undefined;
/** Started on first use, so the home screen stays light. */
export const engine = () =>
  (remote ??= Comlink.wrap<Engine>(new Worker(new URL('../workers/engine.worker.ts', import.meta.url), { type: 'module' })));
