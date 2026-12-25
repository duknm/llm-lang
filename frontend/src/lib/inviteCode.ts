// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file

/** "ABCDE23456" as people see it: easier to read out and to type. The API ignores the dash. */
export const formatInviteCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

/** The code goes after "#": browsers never send that part to a server, so it is in no log. */
export const joinPath = (code: string) => (code ? `/join#${encodeURIComponent(code)}` : '/join');

/** The code in the "#..." of an invite link. Empty when the link is damaged. */
export function readInviteHash(hash: string): string {
  try {
    const code = decodeURIComponent(hash.replace(/^#/, ''));
    return /^[\p{L}\p{N}\p{Pd}\s]{1,100}$/u.test(code) ? code : '';
  } catch {
    return '';
  }
}
