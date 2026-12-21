import { describe, expect, it } from 'vitest';
import { detectMimeByMagicBytes } from './magic-bytes.validator';

describe('detectMimeByMagicBytes', () => {
  it('detecta PDF real por encabezado %PDF', () => {
    const buf = Buffer.from('%PDF-1.7\n1 0 obj', 'ascii');
    expect(detectMimeByMagicBytes(buf)).toBe('application/pdf');
  });

  it('detecta PNG y JPEG por magic bytes', () => {
    expect(detectMimeByMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png');
    expect(detectMimeByMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  });

  it('rechaza texto plano disfrazado de archivo adjunto', () => {
    expect(detectMimeByMagicBytes(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });
});
