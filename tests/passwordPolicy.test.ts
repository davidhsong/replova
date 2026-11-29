import assert from 'node:assert/strict'
import test from 'node:test'
import { validNewPassword } from '../lib/passwordPolicy'

test('new passwords count Unicode characters and preserve spaces in passphrases', () => {
  assert.equal(validNewPassword('x'.repeat(14)), false)
  assert.equal(validNewPassword('x'.repeat(15)), true)
  assert.equal(validNewPassword('a good passphrase with spaces'), true)
  assert.equal(validNewPassword('🌿'.repeat(8)), false)
  assert.equal(validNewPassword('🌿'.repeat(15)), true)
  assert.equal(validNewPassword(null), false)
})
