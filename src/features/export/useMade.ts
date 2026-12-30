import { useEffect, useRef, useState } from 'react';
import { MIME } from '../../engine/types';
import type { ExportResult } from '../../workers/engine.worker';

export interface Done<R extends ExportResult = ExportResult> { is: 'done'; result: R; file: File; url: string; /** The picture to show. A PDF can't be shown in the page. */ picture: string }
export type Made<R extends ExportResult = ExportResult> = { is: 'idle' | 'blank' | 'failed' } | { is: 'working'; last?: Done<R> } | Done<R>;

/**
 * Makes the real file whenever `key` changes, so what's shown is exactly what gets saved.
 * One at a time: changes made while it's busy wait, and only the newest of them is made.
 */
export function useMade<R extends ExportResult>(key: string | undefined, make: () => Promise<R>, name: (r: R) => string, delay = 0): Made<R> {
  const [made, setMade] = useState<Made<R>>({ is: 'idle' });
  const wanted = useRef<{ key?: string; make: typeof make; name: typeof name }>({ make, name }), busy = useRef(false), finished = useRef<object | undefined>(undefined), last = useRef<Done<R> | undefined>(undefined), alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; forget(last.current); last.current = undefined; };
  }, []);
  useEffect(() => {
    wanted.current = { key, make, name };
    if (key === undefined) return setMade({ is: 'idle' });
    setMade({ is: 'working', last: last.current });
    const run = async () => {
      if (busy.current || finished.current === wanted.current) return;
      busy.current = true;
      let at: typeof wanted.current, next: Made<R>;
      do {
        at = wanted.current;
        try {
          const result = await at.make(), type = MIME[result.format], file = new File([result.bytes], `${at.name(result)}.${result.format}`, { type });
          const url = URL.createObjectURL(file);
          next = { is: 'done', result, file, url, picture: result.inside ? URL.createObjectURL(new Blob([result.inside], { type: MIME.jpg })) : url };
          if (wanted.current !== at) forget(next);
        } catch (e) { console.warn('Could not make the file:', String(e)); next = { is: 'failed' }; }
      } while (wanted.current !== at && wanted.current.key !== undefined);
      busy.current = false;
      finished.current = at;
      if (!alive.current || wanted.current !== at) return forget(next.is === 'done' ? next : undefined);
      const old = last.current;
      last.current = next.is === 'done' ? next : undefined;
      setMade(next);
      setTimeout(() => forget(old), 1000); // after the new picture is on screen
    };
    const timer = setTimeout(() => void run(), delay);
    return () => clearTimeout(timer);
    // The key stands for everything `make` uses.
  }, [key]);
  return made;
}
const forget = (d?: Done) => { if (d) { URL.revokeObjectURL(d.url); URL.revokeObjectURL(d.picture); } };
export const shown = (m: Made) => (m.is === 'done' ? m : m.is === 'working' ? m.last : undefined);
