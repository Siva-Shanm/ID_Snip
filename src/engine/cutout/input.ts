/** Colours from -1 to 1, one channel after another. Empty areas count as white. */
export function modelInput({ data, width, height }: ImageData): Float32Array<ArrayBuffer> {
  const n = width * height, x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3]! / 255;
    for (let c = 0; c < 3; c++) x[c * n + i] = (data[i * 4 + c]! * a + 255 * (1 - a)) / 127.5 - 1;
  }
  return x;
}
