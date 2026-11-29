import assert from 'node:assert/strict'
import test from 'node:test'
import { passwordStrength, validNewPassword } from '../lib/passwordPolicy'

test('new passwords count Unicode characters and preserve spaces in passphrases', () => {
  assert.equal(validNewPassword('x'.repeat(14)), false)
  assert.equal(validNewPassword('x'.repeat(15)), true)
  assert.equal(validNewPassword('a good passphrase with spaces'), true)
  assert.equal(validNewPassword('🌿'.repeat(8)), false)
  assert.equal(validNewPassword('🌿'.repeat(15)), true)
  assert.equal(validNewPassword(null), false)
})
test('strength is advisory and recognizes sequences, repetition and long passphrases', () => {
  assert.equal(validNewPassword('Password123456!'), true)
  for (const value of ['Password123456!', 'abcabcabcabcabcabc', '654321654321654321'])
    assert.equal(passwordStrength(value).score, 1)
  assert.deepEqual(passwordStrength('Password123456!').variety, [true, true, true, true])
  assert.equal(passwordStrength('lunar copper orchard ferry').score, 4)
})
