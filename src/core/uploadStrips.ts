import * as THREE from 'three';
import type { Pacer } from './prepare';


const STRIP = 1 << 20;

type Props = { __webglTexture?: WebGLTexture; __version?: number };

function inMemory(canvas: HTMLCanvasElement): boolean {
  const attributes = canvas.getContext('2d')?.getContextAttributes?.();
  return attributes?.willReadFrequently === true;
}

export async function uploadInStrips(renderer: THREE.WebGLRenderer, t: THREE.Texture, pacer: Pacer): Promise<boolean> {
  const image = t.image as HTMLCanvasElement | ImageBitmap | null;
  const canvas = typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement;
  const bitmap = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;
  if (!image || !(canvas || bitmap)) return false;
  const { width, height } = image;
  if (width * height * 4 < 2 * STRIP || Math.max(width, height) > renderer.capabilities.maxTextureSize) return false;
  if (t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType || t.mipmaps.length > 0 || t.premultiplyAlpha) return false;
  if (canvas && !inMemory(image as HTMLCanvasElement)) return false;
  const { properties, state } = renderer;
  const sent = (properties.get(t.source) as Props).__version;
  if (sent !== undefined && sent !== t.source.version) return false;

  let made = false;
  const store = state.texStorage2D;
  state.texStorage2D = (...args: Parameters<typeof store>) => {
    made = true;
    store(...args);
  };
  t.source.dataReady = false;
  try {
    renderer.initTexture(t);
  } finally {
    t.source.dataReady = true;
    state.texStorage2D = store;
  }
  if (!made) return true;

  const gl = renderer.getContext() as WebGL2RenderingContext;
  const texture = (properties.get(t) as Props).__webglTexture!;
  const g = canvas ? (image as HTMLCanvasElement).getContext('2d')! : null;
  const rows = Math.max(1, Math.floor(STRIP / (width * 4)));
  const bind = (): boolean => {
    if (gl.isContextLost() || (renderer.properties.get(t) as Props).__webglTexture !== texture) return false;
    state.activeTexture(gl.TEXTURE0);
    state.bindTexture(gl.TEXTURE_2D, texture);
    return true;
  };
  for (let y = 0; y < height; y += rows) {
    await pacer.tick();
    if (!bind()) return true;
    const n = Math.min(rows, height - y);
    if (g) {
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, t.flipY);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      state.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, t.flipY ? height - y - n : y, width, n, gl.RGBA, gl.UNSIGNED_BYTE, g.getImageData(0, y, width, n));
    } else {
      state.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, n, gl.RGBA, gl.UNSIGNED_BYTE, image as ImageBitmap);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    }
    pacer.spend(width * n * 4);
  }
  if (t.generateMipmaps && t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter) {
    await pacer.tick();
    if (bind()) gl.generateMipmap(gl.TEXTURE_2D);
    pacer.spend((width * height * 4) / 3);
  }
  return true;
}
