export const minimumPasswordLength = 15
export function validNewPassword(value: unknown): value is string {
  return typeof value === 'string' && Array.from(value).length >= minimumPasswordLength
}
// Advisory only. The server enforces validNewPassword independently of this estimate.
export function passwordStrength(password: string) {
  const characters = Array.from(password)
  const lower = password.toLowerCase()
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].map((test) =>
    test.test(password),
  )
  let score =
    characters.length >= 24 ? 4 : characters.length >= 18 ? 3 : characters.length >= 12 ? 2 : 1
  if (characters.length >= 15 && variety.filter(Boolean).length >= 3) score++
  const predictable =
    /password|p[a@]ssw[o0]rd|letmein|qwerty|asdfgh|welcome|iloveyou|123456|654321|abcdef|fedcba|098765/i
  if (predictable.test(lower) || /(.{1,6})\1{2,}/u.test(lower) || new Set(characters).size <= 3)
    score = 1
  return { score: password ? Math.min(4, score) : 0, variety }
}
