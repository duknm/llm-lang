// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, phần đọc zip tách từ officeFile để file chương dùng chung

import { unzipSync } from 'fflate';

export class ZipError extends Error {
  constructor(readonly reason: 'damaged' | 'tooLarge') {
    super(reason);
  }
}

/** Nothing is unpacked before its size is known. */
export interface ZipFile {
  /** Unpacked, as the file states it. */
  sizes: Map<string, number>;
  /** Unpacks these parts, those that exist, unless they take more than `maxBytes` together. */
  unpack(names: string[], maxBytes: number): Record<string, Uint8Array>;
}

export const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

export function openZip(bytes: Uint8Array): ZipFile {
  const sizes = new Map<string, number>();
  const unzip = (filter: (file: { name: string; originalSize: number }) => boolean) => {
    try {
      return unzipSync(bytes, { filter });
    } catch {
      throw new ZipError('damaged');
    }
  };
  unzip((file) => {
    // No program writes a part twice, and only one of the sizes would count below.
    if (sizes.has(file.name)) throw new Error();
    sizes.set(file.name, file.originalSize);
    return false;
  });

  return {
    sizes,
    unpack(names, maxBytes) {
      // fflate never writes more than the size the file states, so a false size cannot get past this.
      const total = names.reduce((sum, name) => sum + (sizes.get(name) ?? 0), 0);
      if (total > maxBytes) throw new ZipError('tooLarge');
      const wanted = new Set(names);
      return unzip((file) => wanted.has(file.name));
    },
  };
}
