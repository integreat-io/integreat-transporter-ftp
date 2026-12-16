import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient, { type SftpConnectConfig } from 'ssh2-sftp-client'
import type { Server } from 'ssh2'

import { createSftpServer } from './sftpServer.js'
import { privateKey } from './tests/privateKey.js'
import { fstat } from './tests/fstat.js'

// Setup

const createFtpOptions = (port: number): SftpConnectConfig => ({
  host: 'localhost',
  port,
  username: 'johnf',
  password: 's3cr3t',
})

const file = {
  id: 'file1.csv',
  content: 'id;title\n1;Line 1\n2;Line 2',
  createdAt: new Date('2023-03-18T00:43:14.183Z'),
  updatedAt: new Date('2023-03-19T13:04:53.992Z'),
}

const startServer = (server: Server, port: number) =>
  new Promise<void>((resolve) => server.listen(port, 'localhost', resolve))

const endClientAndCloseServer =
  (client: FtpClient, server: Server) => async () => {
    await client.end().catch(() => undefined)
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }

// Tests

test('should not start the server', () => {
  const login = sinon.stub().resolves(undefined)

  const server = createSftpServer(privateKey, login)

  assert.equal(server.address(), null)
})

test(
  'should serve files with the session options returned from login',
  { timeout: 5000 },
  async (t) => {
    const port = 3100
    const dispatch = sinon.stub().resolves({ status: 'ok', data: file })
    const login = sinon.stub().resolves({
      dispatch,
      host: 'sftp.service.com',
      port: 22,
      ident: { id: 'johnf' },
    })
    const client = new FtpClient()
    client.on('error', () => undefined)
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/entries',
        id: 'file1.csv',
        host: 'sftp.service.com',
        port: 22,
      },
      meta: { ident: { id: 'johnf' } },
    }

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))
    await client.connect(createFtpOptions(port))
    const response = await client.get('/entries/file1.csv')

    assert.equal(login.callCount, 1)
    assert.deepEqual(login.args[0], ['johnf', 's3cr3t'])
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.toString(), file.content)
  },
)

test(
  'should connect clients that prefer group exchange key exchange',
  { timeout: 5000 },
  async (t) => {
    const port = 3121
    const dispatch = sinon.stub().resolves({ status: 'ok', data: file })
    const login = sinon.stub().resolves({ dispatch, ident: { id: 'johnf' } })
    const client = new FtpClient()
    client.on('error', () => undefined)
    const options = {
      ...createFtpOptions(port),
      algorithms: {
        kex: [
          'diffie-hellman-group-exchange-sha256' as const,
          'ecdh-sha2-nistp256' as const,
        ],
      },
    }

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))
    await client.connect(options)
    const response = await client.get('/entries/file1.csv')

    assert.equal(response.toString(), file.content)
  },
)

test(
  'should leave host and port out of the action when login returns none',
  { timeout: 5000 },
  async (t) => {
    const port = 3120
    const dispatch = sinon.stub().resolves({ status: 'ok', data: file })
    const login = sinon.stub().resolves({ dispatch, ident: { id: 'johnf' } })
    const client = new FtpClient()
    client.on('error', () => undefined)
    const expectedAction = {
      type: 'GET',
      payload: { path: '/entries', id: 'file1.csv' },
      meta: { ident: { id: 'johnf' } },
    }

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))
    await client.connect(createFtpOptions(port))
    await client.get('/entries/file1.csv')

    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
  },
)

test(
  'should reject login when login returns undefined',
  { timeout: 5000 },
  async (t) => {
    const port = 3101
    const login = sinon.stub().resolves(undefined)
    const client = new FtpClient()
    client.on('error', () => undefined)

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))

    await assert.rejects(client.connect(createFtpOptions(port)))
    assert.equal(login.callCount, 1)
  },
)

test('should reject login when login throws', { timeout: 5000 }, async (t) => {
  const port = 3102
  const loginError = new Error('Service is down')
  const login = sinon.stub().rejects(loginError)
  const onError = sinon.stub()
  const client = new FtpClient()
  client.on('error', () => undefined)

  const server = createSftpServer(privateKey, login, onError)
  await startServer(server, port)
  t.after(endClientAndCloseServer(client, server))

  await assert.rejects(client.connect(createFtpOptions(port)))
  assert.equal(login.callCount, 1)
  assert.equal(onError.callCount, 1)
  const [error, context] = onError.args[0]
  assert.equal(error.message, 'SFTP login failed for user johnf')
  assert.equal(error.cause, loginError)
  assert.equal(context.username, 'johnf')
  assert.equal(typeof context.ip, 'string')
})

test(
  'should log errors to the console when no onError is given',
  { timeout: 5000 },
  async (t) => {
    const port = 3108
    const login = sinon.stub().rejects(new Error('Service is down'))
    const client = new FtpClient()
    client.on('error', () => undefined)
    const consoleStub = sinon.stub(console, 'error')
    t.after(() => consoleStub.restore())

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))

    await assert.rejects(client.connect(createFtpOptions(port)))
    assert.equal(consoleStub.callCount, 1)
    assert.equal(
      consoleStub.args[0][0],
      '*** SFTP login failed for user johnf: Error: Service is down',
    )
  },
)

test(
  'should leave items with an invalid date out of a directory listing',
  { timeout: 5000 },
  async (t) => {
    const port = 3109
    const invalidFile = {
      ...file,
      id: 'file2.csv',
      updatedAt: new Date('nope'),
    }
    const dispatch = sinon
      .stub()
      .resolves({ status: 'ok', data: [file, invalidFile] })
    const login = sinon.stub().resolves({ dispatch, ident: { id: 'johnf' } })
    const onError = sinon.stub()
    const client = new FtpClient()
    client.on('error', () => undefined)

    const server = createSftpServer(privateKey, login, onError)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))
    await client.connect(createFtpOptions(port))
    const response = await client.list('/')

    assert.deepEqual(
      response.map((item) => item.name),
      ['file1.csv'],
    )
    assert.equal(onError.callCount, 0)
  },
)

test(
  'should stat a file with an invalid date with the current time',
  { timeout: 5000 },
  async (t) => {
    const port = 3110
    const invalidFile = { ...file, updatedAt: new Date('nope') }
    const dispatch = sinon.stub().resolves({ status: 'ok', data: invalidFile })
    const login = sinon.stub().resolves({ dispatch, ident: { id: 'johnf' } })
    const client = new FtpClient()
    client.on('error', () => undefined)
    const before = Math.floor(Date.now() / 1000) * 1000

    const server = createSftpServer(privateKey, login)
    await startServer(server, port)
    t.after(endClientAndCloseServer(client, server))
    await client.connect(createFtpOptions(port))
    const stats = await client.stat('/file1.csv')

    assert.ok(stats.modifyTime >= before, `modifyTime ${stats.modifyTime}`)
    assert.ok(stats.accessTime >= before, `accessTime ${stats.accessTime}`)
  },
)

// Tests -- dispatch throwing

const actionsWithThrowingDispatch = [
  {
    name: 'list',
    port: 3103,
    run: (client: FtpClient) => client.list('/'),
    message: 'list: Failure /',
  },
  {
    name: 'get',
    port: 3104,
    run: (client: FtpClient) => client.get('/file1.csv'),
    message: 'get: Failure /file1.csv',
  },
  {
    name: 'stat',
    port: 3105,
    run: (client: FtpClient) => client.stat('/file1.csv'),
    message: '_xstat: No such file: /file1.csv',
  },
  {
    name: 'delete',
    port: 3106,
    run: (client: FtpClient) => client.delete('/file1.csv'),
    message: 'delete: Failure /file1.csv',
  },
  {
    name: 'fstat',
    port: 3107,
    run: (client: FtpClient) => fstat(client, '/file1.csv'),
    message: 'Failure',
  },
]

for (const { name, port, run, message } of actionsWithThrowingDispatch) {
  test(
    `should reply with failure to ${name} when dispatch throws`,
    { timeout: 5000 },
    async (t) => {
      const dispatchError = new Error('Service is down')
      const dispatch = sinon.stub().rejects(dispatchError)
      const login = sinon.stub().resolves({ dispatch, host: 'localhost', port })
      const client = new FtpClient()
      client.on('error', () => undefined)
      const onError = sinon.stub()

      const server = createSftpServer(privateKey, login, onError)
      await startServer(server, port)
      t.after(endClientAndCloseServer(client, server))
      await client.connect(createFtpOptions(port))

      await assert.rejects(run(client), { message })
      assert.equal(dispatch.callCount, 1)
      assert.equal(onError.callCount, 1)
      const [error, context] = onError.args[0]
      assert.match(error.message, /^SFTP request \d+ failed$/)
      assert.equal(error.cause, dispatchError)
      assert.equal(context.username, 'johnf')
    },
  )
}
