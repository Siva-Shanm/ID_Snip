import { createFaceFinder, type FaceFinder } from '../../engine/vision/face';
import type { Face } from '../../engine/types';

let finder: Promise<FaceFinder> | undefined;

export async function findOnPage(photo: HTMLCanvasElement): Promise<Face[]> {
  finder ??= createFaceFinder().catch((e) => { finder = undefined; throw e; });
  return (await finder).find(photo, photo);
}
