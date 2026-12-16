import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient, { type SftpConnectConfig } from 'ssh2-sftp-client'
import type { Authentication } from 'integreat'

import listen from './listen.js'
import stopListening from './stopListening.js'
import type { Connection } from './types.js'
import { privateKey } from './tests/privateKey.js'
import { fstat } from './tests/fstat.js'

// Setup

const createFtpOptions = (port: number): SftpConnectConfig => ({
  host: 'localhost',
  port,
  username: 'johnf',
  password: 's3cr3t',
  // debug: console.log,
})

const files = [
  {
    id: 'file1.csv',
    content: 'id;title\n1;Line 1\n2;Line 2',
    createdAt: new Date('2023-03-18T00:43:14.183Z'),
    updatedAt: new Date('2023-03-19T13:04:53.992Z'),
  },
  {
    id: 'file2.csv',
    content: '',
    createdAt: new Date('2023-03-18T07:14:44.009Z'),
    updatedAt: new Date('2023-03-19T17:14:45.123Z'),
  },
]

const authenticate = async (authentication: Authentication) =>
  authentication.status === 'granted' &&
  authentication.key === 'johnf' &&
  authentication.secret === 's3cr3t'
    ? {
        status: 'ok',
        access: { ident: { id: 'userFromIntegreat' } },
      }
    : { status: 'autherror', error: 'Not authorized' }

const endClientAndStopListening =
  (client: FtpClient, connection: Connection) => async () => {
    await client.end().catch(() => undefined)
    await stopListening(connection)
  }

// Tests -- directory

test(
  'should respond to incoming ftp request for directory content',
  { timeout: 5000 },
  async (t) => {
    const port = 3020
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
    const connection: Connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries'
    const expectedAction = {
      type: 'GET',
      payload: { path: '/entries', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = [
      {
        type: '-',
        name: 'file1.csv',
        size: 26,
        modifyTime: 1679231094000,
        accessTime: 1679231094000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  26 Mar 19 13:04 file1.csv',
      },
      {
        type: '-',
        name: 'file2.csv',
        size: 0,
        modifyTime: 1679246085000,
        accessTime: 1679246085000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  0 Mar 19 17:14 file2.csv',
      },
    ]

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.list(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.ok(connection.server)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming ftp request for directory content with path ending in slash',
  { timeout: 5000 },
  async (t) => {
    const port = 3021
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/'
    const expectedAction = {
      type: 'GET',
      payload: { path: '/', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = [
      {
        type: '-',
        name: 'file1.csv',
        size: 26,
        modifyTime: 1679231094000,
        accessTime: 1679231094000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  26 Mar 19 13:04 file1.csv',
      },
      {
        type: '-',
        name: 'file2.csv',
        size: 0,
        modifyTime: 1679246085000,
        accessTime: 1679246085000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  0 Mar 19 17:14 file2.csv',
      },
    ]

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.list(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming ftp request for directory with dot path',
  { timeout: 5000 },
  async (t) => {
    const port = 3022
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '.'
    const expectedAction = {
      type: 'GET',
      payload: { path: '/', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = [
      {
        type: '-',
        name: 'file1.csv',
        size: 26,
        modifyTime: 1679231094000,
        accessTime: 1679231094000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  26 Mar 19 13:04 file1.csv',
      },
      {
        type: '-',
        name: 'file2.csv',
        size: 0,
        modifyTime: 1679246085000,
        accessTime: 1679246085000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  0 Mar 19 17:14 file2.csv',
      },
    ]

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.list(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming ftp request for directory with slash and dot path',
  { timeout: 5000 },
  async (t) => {
    const port = 3023
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/.'
    const expectedAction = {
      type: 'GET',
      payload: { path: '/', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = [
      {
        type: '-',
        name: 'file1.csv',
        size: 26,
        modifyTime: 1679231094000,
        accessTime: 1679231094000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  26 Mar 19 13:04 file1.csv',
      },
      {
        type: '-',
        name: 'file2.csv',
        size: 0,
        modifyTime: 1679246085000,
        accessTime: 1679246085000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  0 Mar 19 17:14 file2.csv',
      },
    ]

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.list(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should filter away data not in the expected format',
  { timeout: 5000 },
  async (t) => {
    const port = 3024
    const dispatch = sinon
      .stub()
      .resolves({ status: 'ok', data: [...files, {}] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries'
    const expectedAction = {
      type: 'GET',
      payload: { path: '/entries', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.list(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.length, 2) // We've filtered away the empty object
  },
)

test('should handle unknown directory', { timeout: 5000 }, async (t) => {
  const port = 3025
  const dispatch = sinon
    .stub()
    .resolves({ status: 'notfound', error: 'No such directory or whatever' })
  const connection = {
    status: 'ok',
    incoming: { host: 'localhost', port, privateKey },
  }
  const options = createFtpOptions(port)
  const client = new FtpClient()
  client.on('error', console.error)
  const path = '/entries'

  const ret = await listen(dispatch, connection, authenticate)
  t.after(endClientAndStopListening(client, connection))
  await assert.doesNotReject(client.connect(options))
  await assert.rejects(client.list(path), {
    message: 'list: No such file or directory /entries',
  })

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(dispatch.callCount, 1)
})

test(
  'should handle errors from dispatch when fetching directory content',
  { timeout: 5000 },
  async (t) => {
    const port = 3026
    const dispatch = sinon
      .stub()
      .resolves({ status: 'badrequest', error: 'No matching endpoint' })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    await assert.rejects(client.list(path), {
      message: 'list: Failure /entries',
    })

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
  },
)

test(
  'should respond to incoming REALPATH request for directory',
  { timeout: 5000 },
  async (t) => {
    const port = 3027
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries'
    const expected = '/entries'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.realPath(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming REALPATH request for current directory',
  { timeout: 5000 },
  async (t) => {
    const port = 3028
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '.'
    const expected = '/'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.realPath(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.deepEqual(response, expected)
  },
)

// Tests -- file read

test(
  'should respond to incoming ftp request for file content',
  { timeout: 5000 },
  async (t) => {
    const port = 3030
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/entries',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = 'id;title\n1;Line 1\n2;Line 2'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.get(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.toString(), expected)
  },
)

test(
  'should respond to incoming ftp request for file content on root',
  { timeout: 5000 },
  async (t) => {
    const port = 3031
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = 'id;title\n1;Line 1\n2;Line 2'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.get(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.toString(), expected)
  },
)

test('should handle unknown file', { timeout: 5000 }, async (t) => {
  const port = 3032
  const dispatch = sinon
    .stub()
    .resolves({ status: 'notfound', error: 'The file is missing' })
  const connection = {
    status: 'ok',
    incoming: { host: 'localhost', port, privateKey },
  }
  const options = createFtpOptions(port)
  const client = new FtpClient()
  client.on('error', console.error)
  const path = '/entries/file1.csv'

  const ret = await listen(dispatch, connection, authenticate)
  t.after(endClientAndStopListening(client, connection))
  await assert.doesNotReject(client.connect(options))
  await assert.rejects(client.get(path), {
    message: 'get: No such file or directory /entries/file1.csv',
  })

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(dispatch.callCount, 1)
})

test(
  'should handle unknown error when fetching file',
  { timeout: 5000 },
  async (t) => {
    const port = 3033
    const dispatch = sinon
      .stub()
      .resolves({ status: 'error', error: 'Just not right' })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries/file1.csv'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    await assert.rejects(client.get(path), {
      message: 'get: Failure /entries/file1.csv',
    })

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
  },
)

test(
  'should respond to incoming REALPATH request for file with full path',
  { timeout: 5000 },
  async (t) => {
    const port = 3034
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries/file.csv'
    const expected = '/entries/file.csv'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.realPath(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming REALPATH request for filename only',
  { timeout: 5000 },
  async (t) => {
    const port = 3035
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = 'file.csv'
    const expected = '/file.csv'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.realPath(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming REALPATH request for filename in current folder',
  { timeout: 5000 },
  async (t) => {
    const port = 3036
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = './file.csv'
    const expected = '/file.csv'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.realPath(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.deepEqual(response, expected)
  },
)

// Tests -- stat

test(
  'should respond to incoming STAT request for root directory',
  { timeout: 5000 },
  async (t) => {
    const port = 3040
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/'

    const before = Math.round(Date.now() / 1000) * 1000
    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.stat(path)
    const after = Math.round(Date.now() / 1000) * 1000

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(response.mode, 0o40444)
    assert.equal(response.uid, 1000)
    assert.equal(response.gid, 1000)
    assert.equal(response.size, 0)
    assert.equal(response.isDirectory, true)
    assert.equal(response.accessTime >= before, true)
    assert.equal(response.accessTime <= after, true)
    assert.equal(response.accessTime, response.modifyTime)
  },
)

test(
  'should respond to incoming STAT request for root directory with full permissions',
  { timeout: 5000 },
  async (t) => {
    const port = 3041
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: {
        host: 'localhost',
        port,
        privateKey,
        access: { GET: true, SET: true, DELETE: true },
      },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/'

    const before = Math.round(Date.now() / 1000) * 1000
    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.stat(path)
    const after = Math.round(Date.now() / 1000) * 1000

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(response.mode, 0o40777)
    assert.equal(response.uid, 1000)
    assert.equal(response.gid, 1000)
    assert.equal(response.size, 0)
    assert.equal(response.isDirectory, true)
    assert.equal(response.accessTime >= before, true)
    assert.equal(response.accessTime <= after, true)
    assert.equal(response.accessTime, response.modifyTime)
  },
)

test(
  'should respond to incoming STAT request for file on root',
  { timeout: 5000 },
  async (t) => {
    const port = 3042
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = {
      mode: 0o100444,
      uid: 1000,
      gid: 1000,
      size: 26,
      isDirectory: false,
      isBlockDevice: false,
      isCharacterDevice: false,
      isFIFO: false,
      isFile: true,
      isSocket: false,
      isSymbolicLink: false,
      modifyTime: 1679231094000,
      accessTime: 1679231094000,
    }

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.stat(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming LSTAT request for file on root',
  { timeout: 5000 },
  async (t) => {
    const port = 3043
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected = {
      mode: 0o100444,
      uid: 1000,
      gid: 1000,
      size: 26,
      isDirectory: false,
      isBlockDevice: false,
      isCharacterDevice: false,
      isFIFO: false,
      isFile: true,
      isSocket: false,
      isSymbolicLink: false,
      modifyTime: 1679231094000,
      accessTime: 1679231094000,
    }

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.lstat(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.deepEqual(response, expected)
  },
)

test(
  'should respond to incoming FSTAT request for file on root',
  { timeout: 5000 },
  async (t) => {
    const port = 3044
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await fstat(client, path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.mode, 0o100444)
    assert.equal(response.uid, 1000)
    assert.equal(response.gid, 1000)
    assert.equal(response.size, 26)
    assert.equal(response.isFile(), true)
    assert.equal(response.mtime, 1679231094)
    assert.equal(response.atime, 1679231094)
  },
)

test(
  'should respond to incoming FSTAT request for root directory',
  { timeout: 5000 },
  async (t) => {
    const port = 3045
    const dispatch = sinon.stub().resolves({ status: 'ok', data: null })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/'

    const before = Math.round(Date.now() / 1000)
    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await fstat(client, path, true)
    const after = Math.round(Date.now() / 1000)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 0)
    assert.equal(response.mode, 0o40444)
    assert.equal(response.size, 0)
    assert.equal(response.isDirectory(), true)
    assert.equal(response.mtime >= before, true)
    assert.equal(response.mtime <= after, true)
  },
)

// Tests -- file remove

test(
  'should dispatch DELETE action on file remove',
  { timeout: 5000 },
  async (t) => {
    const port = 3050
    const dispatch = sinon.stub().resolves({ status: 'ok' })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'
    const expectedAction = {
      type: 'DELETE',
      payload: {
        path: '/',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    await client.delete(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
  },
)

test(
  'should throw when trying to remove an unknown file',
  { timeout: 5000 },
  async (t) => {
    const port = 3051
    const dispatch = sinon
      .stub()
      .resolves({ status: 'notfound', error: 'The file is missing' })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/file1.csv'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    await assert.rejects(client.delete(path), {
      message: 'delete: No such file or directory /file1.csv',
    })

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
  },
)

test('should throw when removing file fails', { timeout: 5000 }, async (t) => {
  const port = 3052
  const dispatch = sinon
    .stub()
    .resolves({ status: 'error', error: 'Will not delete' })
  const connection = {
    status: 'ok',
    incoming: { host: 'localhost', port, privateKey },
  }
  const options = createFtpOptions(port)
  const client = new FtpClient()
  client.on('error', console.error)
  const path = '/file1.csv'

  const ret = await listen(dispatch, connection, authenticate)
  t.after(endClientAndStopListening(client, connection))
  await assert.doesNotReject(client.connect(options))
  await assert.rejects(client.delete(path), {
    message: 'delete: Failure /file1.csv',
  })

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(dispatch.callCount, 1)
})

// Tests -- several actions

test(
  'should fetch directory content and then download file',
  { timeout: 5000 },
  async (t) => {
    const port = 3060
    const dispatch = sinon
      .stub()
      .onCall(0)
      .resolves({ status: 'ok', data: files })
      .onCall(1)
      .resolves({ status: 'ok', data: files[0] })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path0 = '/entries'
    const path1 = '/entries/file1.csv'
    const expectedAction0 = {
      type: 'GET',
      payload: { path: '/entries', host: 'localhost', port },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expectedAction1 = {
      type: 'GET',
      payload: {
        path: '/entries',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'userFromIntegreat' } },
    }
    const expected0 = [
      {
        type: '-',
        name: 'file1.csv',
        size: 26,
        modifyTime: 1679231094000,
        accessTime: 1679231094000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  26 Mar 19 13:04 file1.csv',
      },
      {
        type: '-',
        name: 'file2.csv',
        size: 0,
        modifyTime: 1679246085000,
        accessTime: 1679246085000,
        rights: { user: 'r', group: 'r', other: 'r' },
        owner: 1000,
        group: 1000,
        longname: '-r--r--r--  1 anon  anon  0 Mar 19 17:14 file2.csv',
      },
    ]
    const expected1 = 'id;title\n1;Line 1\n2;Line 2'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response0 = await client.list(path0)
    const response1 = await client.get(path1)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 2)
    assert.deepEqual(dispatch.args[0][0], expectedAction0)
    assert.deepEqual(dispatch.args[1][0], expectedAction1)
    assert.deepEqual(response0, expected0)
    assert.deepEqual(response1.toString(), expected1)
  },
)

// Tests -- authentication

test(
  'should authenticate with provided method',
  { timeout: 5000 },
  async (t) => {
    const port = 3070
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files[0] })
    const authenticate = sinon
      .stub()
      .resolves({ status: 'ok', access: { ident: { id: 'johnf' } } })
    const connection = {
      status: 'ok',
      incoming: { host: 'localhost', port, privateKey },
    }
    const options = createFtpOptions(port)
    const client = new FtpClient()
    client.on('error', console.error)
    const path = '/entries/file1.csv'
    const expectedAction = {
      type: 'GET',
      payload: {
        path: '/entries',
        id: 'file1.csv',
        host: 'localhost',
        port,
      },
      meta: { ident: { id: 'johnf' } },
    }
    const expected = 'id;title\n1;Line 1\n2;Line 2'

    const ret = await listen(dispatch, connection, authenticate)
    t.after(endClientAndStopListening(client, connection))
    await assert.doesNotReject(client.connect(options))
    const response = await client.get(path)

    assert.equal(ret.status, 'ok', ret.error)
    assert.equal(dispatch.callCount, 1)
    assert.deepEqual(dispatch.args[0][0], expectedAction)
    assert.equal(response.toString(), expected)
  },
)

// Tests -- error handling

test('should return error when no connection', { timeout: 5000 }, async () => {
  const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
  const connection = null

  const ret = await listen(dispatch, connection, authenticate)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(ret.error, 'FTP transporter cannot listen without a connection')
})

test(
  'should return error when no host or port',
  { timeout: 5000 },
  async () => {
    const dispatch = sinon.stub().resolves({ status: 'ok', data: files })
    const connection = { status: 'ok' }

    const ret = await listen(dispatch, connection, authenticate)

    assert.equal(ret.status, 'badrequest', ret.error)
    assert.equal(
      ret.error,
      'FTP transporter cannot listen without a host, a port, and a private key',
    )
  },
)
