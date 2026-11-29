export const minimumPasswordLength = 15
export function validNewPassword(value: unknown): value is string {
  return typeof value === 'string' && Array.from(value).length >= minimumPasswordLength
}
