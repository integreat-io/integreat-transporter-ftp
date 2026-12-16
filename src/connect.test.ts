import test from 'node:test'
import assert from 'node:assert/strict'
import FtpClient, { type SftpConnectConfig } from 'ssh2-sftp-client'
import { SFTPWrapper } from 'ssh2'

import connect from './connect.js'

// Tests -- outgoing

test('should return connection with connect function', async () => {
  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = null
  const connection = null

  const ret = await connect(FtpClient)(options, auth, connection)

  assert.equal(ret.status, 'ok')
  assert.equal(typeof ret.connect, 'function')
})

test('should return client when calling connect()', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }

  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = null
  const connection = null
  const expectedOptions = {
    host: 'server.test',
    port: 22,
  }

  const ret = await connect(MockClient)(options, auth, connection)
  const client = await ret.connect?.(null)

  assert.equal(ret.status, 'ok')
  assert.equal(client instanceof MockClient, true)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should treat baseUri as an alias of host', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }

  const options = {
    baseUri: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = null
  const connection = null
  const expectedOptions = {
    host: 'server.test',
    port: 22,
  }

  const ret = await connect(MockClient)(options, auth, connection)
  const client = await ret.connect?.(null)

  assert.equal(ret.status, 'ok')
  assert.equal(client instanceof MockClient, true)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should connect with auth', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }
  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = { key: 'johnf', secret: 's3cr3t' }
  const connection = null
  const expectedOptions = {
    host: 'server.test',
    port: 22,
    username: 'johnf',
    password: 's3cr3t',
  }

  const ret = await connect(MockClient)(options, null, connection)
  const client = await ret.connect?.(auth)

  assert.equal(ret.status, 'ok')
  assert.equal(client instanceof MockClient, true)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should connect with auth given to a reused connection', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }
  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = { key: 'johnf', secret: 's3cr3t' }
  const expectedOptions = {
    host: 'server.test',
    port: 22,
    username: 'johnf',
    password: 's3cr3t',
  }

  const first = await connect(MockClient)(options, null, null)
  const ret = await connect(MockClient)(options, auth, first)
  await ret.connect?.(auth)

  assert.equal(ret, first)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should cast port to number', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }

  const options = {
    host: 'server.test',
    port: '22',
    path: '/folder',
  }
  const auth = null
  const connection = null
  const expectedOptions = {
    host: 'server.test',
    port: 22,
  }

  const ret = await connect(MockClient)(options, auth, connection)
  const client = await ret.connect?.(null)

  assert.equal(ret.status, 'ok')
  assert.equal(client instanceof MockClient, true)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should return existing connection when given', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }

  const options = {
    host: 'server.test',
    port: '22',
    path: '/folder',
  }
  const auth = null
  const connection = { status: 'ok', client: new MockClient() }

  const ret = await connect(MockClient)(options, auth, connection)

  assert.equal(ret, connection)
  assert.equal(calledOptions, null)
})

test('should connect and return new connection when given connection has an error', async () => {
  let calledOptions: SftpConnectConfig | null = null
  class MockClient extends FtpClient {
    async connect(options: SftpConnectConfig) {
      calledOptions = options
      return {} as SFTPWrapper
    }
  }

  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = null
  const connection = { status: 'error', client: new MockClient() }
  const expectedOptions = {
    host: 'server.test',
    port: 22,
  }

  const ret = await connect(MockClient)(options, auth, connection)
  const client = await ret.connect?.(null)

  assert.equal(ret.status, 'ok')
  assert.equal(client instanceof MockClient, true)
  assert.deepEqual(calledOptions, expectedOptions)
})

test('should throw when client.connect() throws', async () => {
  class MockClient extends FtpClient {
    async connect(_options: SftpConnectConfig): Promise<SFTPWrapper> {
      throw new Error('No more, please!')
    }
  }

  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
  }
  const auth = null
  const connection = null

  const ret = await connect(MockClient)(options, auth, connection)

  await assert.rejects(async () => ret.connect?.(null), {
    message: 'Connection failed. Error: No more, please!',
  })
})

// Tests -- incoming

test('should return connection for incoming', async () => {
  const options = {
    incoming: { host: 'localhost', port: 22, privateKey: 'pr1v4t3!' },
  }
  const auth = null
  const connection = null
  const expected = {
    status: 'ok',
    connect: undefined,
    incoming: { host: 'localhost', port: 22, privateKey: 'pr1v4t3!' },
  }

  const ret = await connect(FtpClient)(options, auth, connection)

  assert.deepEqual(ret, expected)
})

test('should return connection with connect function and incoming', async () => {
  const options = {
    host: 'server.test',
    port: 22,
    path: '/folder',
    incoming: { host: 'localhost', port: 22, privateKey: 'pr1v4t3!' },
  }
  const auth = null
  const connection = null

  const ret = await connect(FtpClient)(options, auth, connection)

  assert.equal(ret.status, 'ok')
  assert.equal(typeof ret.connect, 'function')
  assert.deepEqual(ret.incoming, options.incoming)
})
