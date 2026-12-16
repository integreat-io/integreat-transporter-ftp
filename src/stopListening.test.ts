import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient from 'ssh2-sftp-client'

import listen from './listen.js'
import type { Connection } from './types.js'
import { privateKey } from './tests/privateKey.js'

import stopListening from './stopListening.js'

// Setup

const authenticate = async () => ({
  status: 'ok',
  access: { ident: { id: 'johnf' } },
})

const createConnection = (port: number): Connection => ({
  status: 'ok',
  incoming: { host: 'localhost', port, privateKey },
})

const ftpOptions = (port: number) => ({
  host: 'localhost',
  port,
  username: 'johnf',
  password: 's3cr3t',
})

// Tests

test('should stop listening and free the port', { timeout: 5000 }, async () => {
  const port = 3080
  const dispatch = sinon.stub().resolves({ status: 'ok', data: [] })
  const connection = createConnection(port)
  const nextConnection = createConnection(port)
  await listen(dispatch, connection, authenticate)

  const ret = await stopListening(connection)
  const nextRet = await listen(dispatch, nextConnection, authenticate)
  await stopListening(nextConnection)

  assert.deepEqual(ret, { status: 'ok' })
  assert.equal(connection.server, undefined)
  assert.equal(connection.clients, undefined)
  assert.equal(nextRet.status, 'ok', nextRet.error)
})

test('should end connected clients', { timeout: 5000 }, async () => {
  const port = 3081
  const dispatch = sinon.stub().resolves({ status: 'ok', data: [] })
  const connection = createConnection(port)
  const client = new FtpClient(undefined, {}) // Silence the client's default logging of the server ending the connection
  await listen(dispatch, connection, authenticate)
  await client.connect(ftpOptions(port))

  const ret = await stopListening(connection)

  assert.equal(ret.status, 'ok', ret.error)
  await assert.rejects(client.list('/'))
})

test('should return noaction when not listening', async () => {
  const connection = createConnection(3082)

  const ret = await stopListening(connection)

  assert.equal(ret.status, 'noaction')
  assert.equal(ret.error, 'FTP transporter is not listening')
})

test('should return noaction when no connection', async () => {
  const ret = await stopListening(null)

  assert.equal(ret.status, 'noaction')
})
