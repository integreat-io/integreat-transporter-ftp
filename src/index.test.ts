import test from 'node:test'
import assert from 'node:assert/strict'

import transporter from './index.js'

// Tests

test('should be a transporter', () => {
  assert.equal(typeof transporter.authentication, 'string')
  assert.equal(typeof transporter.prepareOptions, 'function')
  assert.equal(typeof transporter.connect, 'function')
  assert.equal(typeof transporter.send, 'function')
  assert.equal(typeof transporter.listen, 'function')
  assert.equal(typeof transporter.stopListening, 'function')
  assert.equal(typeof transporter.disconnect, 'function')
})

test('should have authentication string', () => {
  assert.equal(transporter.authentication, 'asObject')
})

test('should not authenticate before listen', () => {
  assert.equal(transporter.authenticateBeforeListen, false)
})

test('connect should return connection object', async () => {
  const connection = { status: 'ok' }

  const ret = await transporter.connect({}, {}, connection, () => undefined)

  assert.deepEqual(ret, connection)
})

test('should do nothing when callling disconnect', async () => {
  const ret = await transporter.disconnect(null)

  assert.equal(ret, undefined)
})
