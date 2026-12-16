import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient from 'ssh2-sftp-client'

import listen from './listen.js'
import type { Connection } from './types.js'
import { privateKey } from './tests/privateKey.js'

import disconnect from './disconnect.js'

// Tests

test('should do nothing when connection has an error', async () => {
  const connection = {
    status: 'ok',
    connect: async () => ({}) as unknown as FtpClient,
  }

  await assert.doesNotReject(disconnect(connection))
})

test(
  'should stop listening when disconnecting',
  { timeout: 5000 },
  async () => {
    const port = 3090
    const dispatch = sinon.stub().resolves({ status: 'ok', data: [] })
    const authenticate = async () => ({ status: 'ok' })
    const connection: Connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    await listen(dispatch, connection, authenticate)

    await disconnect(connection)

    assert.equal(connection.server, undefined)
  },
)
