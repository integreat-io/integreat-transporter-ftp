import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient, { type SftpConnectConfig } from 'ssh2-sftp-client'
import type { Server } from 'ssh2'

import { createSftpServer } from './sftpServer.js'
import { privateKey } from './tests/privateKey.js'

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
  const login = sinon.stub().rejects(new Error('Service is down'))
  const client = new FtpClient()
  client.on('error', () => undefined)
  const consoleStub = sinon.stub(console, 'error')
  t.after(() => consoleStub.restore())

  const server = createSftpServer(privateKey, login)
  await startServer(server, port)
  t.after(endClientAndCloseServer(client, server))

  await assert.rejects(client.connect(createFtpOptions(port)))
  assert.equal(login.callCount, 1)
})
