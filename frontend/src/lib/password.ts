// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, luật mật khẩu (chuyển từ RegisterPage) và tạo mật khẩu ngẫu nhiên

// The same limits as in the API: PasswordRules.cs and AdminBootstrapper.MinPasswordLength.
export const MIN_PASSWORD_LENGTH = 6;
export const MIN_ADMIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 100;

/** Why this cannot be a new password, or null. */
export function passwordProblem(password: string, minLength = MIN_PASSWORD_LENGTH): string | null {
  if (!password.trim()) return 'Vui lòng nhập mật khẩu.';
  if (password.length < minLength) return `Mật khẩu phải có tối thiểu ${minLength} ký tự.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Mật khẩu tối đa ${MAX_PASSWORD_LENGTH} ký tự.`;
  return null;
}

/** Without 0 O 1 l I, which look alike: the password is read from a message and typed on a phone. */
export const PASSWORD_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const GENERATED_LENGTH = 10;

/** Every character is equally likely at every place. */
export function generatePassword(): string {
  // The bytes above the last full round are thrown away: with a plain remainder the first characters would come more often.
  const limit = 256 - (256 % PASSWORD_CHARACTERS.length);
  let password = '';
  while (password.length < GENERATED_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) password += PASSWORD_CHARACTERS[byte % PASSWORD_CHARACTERS.length];
  }
  return password;
}
