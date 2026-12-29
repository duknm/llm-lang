// LỊCH SỬ THAY ĐỔI
// 2026-12-29: từ chối file có hai mục trùng tên; chặn DOCTYPE ở mọi phần XML
// 2026-12-29: OfficeFileError có tên, để giao diện nhận ra mà không phải tải phần đọc file
// 2026-12-28: tạo file

import { strFromU8, unzipSync } from 'fflate';

/** Why a file cannot be used, in words for the author. */
export class OfficeFileError extends Error {
  name = 'OfficeFileError';
}

export const DAMAGED = 'File này bị hỏng nên không đọc được. Hãy mở file bằng Word hoặc Excel, lưu lại rồi thử lại.';

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((byte, index) => bytes[index] === byte);

/** A .docx or .xlsx file: a zip archive with XML inside. Nothing is unpacked before its size is known. */
export interface OfficeFile {
  names: string[];
  /** Unpacks these parts, those that exist, unless they take more than `maxBytes` together. */
  unpack(names: string[], maxBytes: number): Record<string, Uint8Array>;
}

export function openOfficeFile(bytes: Uint8Array): OfficeFile {
  if (bytes.length === 0) throw new OfficeFileError('File này trống.');
  // Old binary files and files with a password share this signature.
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    throw new OfficeFileError(
      'File này là Word, Excel đời cũ (.doc, .xls) hoặc có đặt mật khẩu nên không đọc được. Hãy mở file, bỏ mật khẩu nếu có, rồi lưu lại dạng .docx hoặc .xlsx.'
    );
  }
  if (!startsWith(bytes, [0x50, 0x4b])) throw new OfficeFileError('Đây không phải file Word (.docx) hay Excel (.xlsx).');

  const sizes = new Map<string, number>();
  const unzip = (filter: (file: { name: string; originalSize: number }) => boolean) => {
    try {
      return unzipSync(bytes, { filter });
    } catch {
      throw new OfficeFileError(DAMAGED);
    }
  };
  unzip((file) => {
    // Office never writes a part twice, and only one of the sizes would count below.
    if (sizes.has(file.name)) throw new Error();
    sizes.set(file.name, file.originalSize);
    return false;
  });

  return {
    names: [...sizes.keys()],
    unpack(names, maxBytes) {
      // fflate never writes more than the size the file states, so a false size cannot get past this.
      const total = names.reduce((sum, name) => sum + (sizes.get(name) ?? 0), 0);
      if (total > maxBytes) {
        throw new OfficeFileError('Nội dung file quá lớn. Hãy chia thành nhiều file nhỏ hơn.');
      }
      return unzip((file) => names.includes(file.name));
    },
  };
}

/** The text of an XML part. Office never writes a DOCTYPE; entities declared in one could grow without limit. */
export function decodeXml(bytes: Uint8Array): string {
  const text = decodeText(bytes);
  if (text.includes('<!DOCTYPE')) throw new OfficeFileError(DAMAGED);
  return text;
}

function decodeText(bytes: Uint8Array): string {
  if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes);
  if (startsWith(bytes, [0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes);
  return strFromU8(bytes).replace(/^\uFEFF/, '');
}

export function parseXml(bytes: Uint8Array): Element {
  const document = new DOMParser().parseFromString(decodeXml(bytes), 'application/xml');
  if (document.getElementsByTagNameNS('*', 'parsererror').length > 0) throw new OfficeFileError(DAMAGED);
  return document.documentElement;
}
