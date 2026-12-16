import test from 'node:test'
import assert from 'node:assert/strict'
import sinon from 'sinon'
import FtpClient from 'ssh2-sftp-client'

import send from './send.js'

// Setup

const dirData = [
  {
    type: '-',
    name: 'entry2.json',
    size: 303741975,
    modifyTime: 1636921620000,
    accessTime: 1636865942000,
    rights: { user: 'rw', group: 'r', other: 'r' },
    owner: 1069,
    group: 1073,
  },
  {
    type: 'd',
    name: 'archive',
    size: 237,
    modifyTime: 1636921620000,
    accessTime: 1636921363000,
    rights: { user: 'rwx', group: 'rx', other: 'rx' },
    owner: 1069,
    group: 1073,
  },
  {
    type: '-',
    name: 'entry1.json',
    size: 303741975,
    modifyTime: 1636890180000,
    accessTime: 1636865939000,
    rights: { user: 'rw', group: 'r', other: 'r' },
    owner: 1069,
    group: 1073,
  },
]

// Tests

test('should fetch data from ftp server', async () => {
  const endStub = sinon.stub().resolves(true)
  const existsStub = sinon.stub().resolves('-')
  const getStub = sinon
    .stub()
    .resolves(Buffer.from('{"id":"ent1","title":"Entry 1"}'))
  const connect = async () =>
    ({ exists: existsStub, get: getStub, end: endStub }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = { status: 'ok', connect }
  const expectedData = '{"id":"ent1","title":"Entry 1"}'

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(existsStub.callCount, 1)
  assert.equal(existsStub.args[0][0], '/folder/entry1.json')
  assert.equal(getStub.callCount, 1)
  assert.equal(getStub.args[0][0], '/folder/entry1.json')
  assert.deepEqual(ret.data, expectedData)
  assert.equal(endStub.callCount, 1)
})

test('should connect with auth from action', async () => {
  const endStub = sinon.stub().resolves(true)
  const existsStub = sinon.stub().resolves('-')
  const getStub = sinon.stub().resolves(Buffer.from('{}'))
  const connect = sinon.stub().resolves({
    exists: existsStub,
    get: getStub,
    end: endStub,
  } as unknown as FtpClient)
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: { uri: '/folder/entry1.json' },
      auth: { key: 'johnf', secret: 's3cr3t' },
    },
  }
  const connection = { status: 'ok', connect }
  const expectedAuth = { key: 'johnf', secret: 's3cr3t' }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(connect.callCount, 1)
  assert.deepEqual(connect.args[0][0], expectedAuth)
})

test('should connect with null auth when action has no auth', async () => {
  const endStub = sinon.stub().resolves(true)
  const existsStub = sinon.stub().resolves('-')
  const getStub = sinon.stub().resolves(Buffer.from('{}'))
  const connect = sinon.stub().resolves({
    exists: existsStub,
    get: getStub,
    end: endStub,
  } as unknown as FtpClient)
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: { options: { uri: '/folder/entry1.json' } },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(connect.callCount, 1)
  assert.equal(connect.args[0][0], null)
})

test('should fetch directory from ftp server', async () => {
  const existsStub = sinon.stub().resolves('d')
  const listStub = sinon.stub().resolves(dirData)
  const connect = async () =>
    ({
      exists: existsStub,
      list: listStub,
      end: async () => undefined,
    }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder',
      },
    },
  }
  const connection = { status: 'ok', connect }
  const expectedData = [
    {
      id: '/folder/entry2.json',
      name: 'entry2.json',
      type: 'file',
      size: 303741975,
      updatedAt: 1636921620000,
    },
    {
      id: '/folder/archive',
      name: 'archive',
      type: 'dir',
      size: 237,
      updatedAt: 1636921620000,
    },
    {
      id: '/folder/entry1.json',
      name: 'entry1.json',
      type: 'file',
      size: 303741975,
      updatedAt: 1636890180000,
    },
  ]

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  assert.equal(existsStub.callCount, 1)
  assert.equal(existsStub.args[0][0], '/folder')
  assert.equal(listStub.callCount, 1)
  assert.equal(listStub.args[0][0], '/folder')
  assert.deepEqual(ret.data, expectedData)
})

test('should fetch directory with trailing slash in uri', async () => {
  const connect = async () =>
    ({
      exists: async () => 'd',
      list: async () => dirData,
      end: async () => undefined,
    }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/',
      },
    },
  }
  const connection = { status: 'ok', connect }
  const expectedIds = [
    '/folder/entry2.json',
    '/folder/archive',
    '/folder/entry1.json',
  ]

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  const ids = (ret.data as { id: string }[]).map((item) => item.id)
  assert.deepEqual(ids, expectedIds)
})

test('should zap double slashes from ids', async () => {
  const connect = async () =>
    ({
      exists: async () => 'd',
      list: async () => dirData,
      end: async () => undefined,
    }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/',
      },
    },
  }
  const connection = { status: 'ok', connect }
  const expectedData = [
    {
      id: '/entry2.json',
      name: 'entry2.json',
      type: 'file',
      size: 303741975,
      updatedAt: 1636921620000,
    },
    {
      id: '/archive',
      name: 'archive',
      type: 'dir',
      size: 237,
      updatedAt: 1636921620000,
    },
    {
      id: '/entry1.json',
      name: 'entry1.json',
      type: 'file',
      size: 303741975,
      updatedAt: 1636890180000,
    },
  ]

  const ret = await send(action, connection)

  assert.equal(ret.status, 'ok', ret.error)
  assert.deepEqual(ret.data, expectedData)
})

test('should return notfound when file does not exist', async () => {
  const existsStub = sinon.stub().resolves(false)
  const connect = async () =>
    ({ exists: existsStub, end: async () => undefined }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry0.json',
      },
    },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'notfound', ret.error)
  assert.equal(typeof ret.error, 'string')
  assert.equal(existsStub.callCount, 1)
  assert.equal(existsStub.args[0][0], '/folder/entry0.json')
})

test('should return badresponse when file is of unknown type', async () => {
  const existsStub = sinon.stub().resolves('u') // File type u doesn't exist
  const connect = async () =>
    ({ exists: existsStub, end: async () => undefined }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry2.json',
      },
    },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badresponse', ret.error)
  assert.equal(typeof ret.error, 'string')
  assert.equal(existsStub.callCount, 1)
  assert.equal(existsStub.args[0][0], '/folder/entry2.json')
})

test('should end client when fetching throws', async () => {
  const endStub = sinon.stub().resolves(true)
  const existsStub = sinon.stub().resolves('-')
  const getStub = sinon.stub().rejects(new Error('Connection lost'))
  const connect = async () =>
    ({ exists: existsStub, get: getStub, end: endStub }) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: { options: { uri: '/folder/entry1.json' } },
  }
  const connection = { status: 'ok', connect }

  await assert.rejects(send(action, connection), { message: 'Connection lost' })

  assert.equal(endStub.callCount, 1)
})

test('should return badrequest when no options', async () => {
  const connect = sinon.stub().resolves({} as unknown as FtpClient)
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {},
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
  assert.equal(connect.callCount, 0)
})

test('should return badrequest when no uri', async () => {
  const connect = sinon.stub().resolves({} as unknown as FtpClient)
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        // No uri,
      },
    },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
  assert.equal(connect.callCount, 0)
})

test('should return badrequest when connection has error', async () => {
  const connect = async () => ({}) as unknown as FtpClient
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = { status: 'badrequest', error: 'No host or uri', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
})

test('should return badrequest when no connection', async () => {
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = null

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
})

test('should return badrequest when no connect method', async () => {
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = { status: 'ok', connect: undefined }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
})

test('should return error when connect method returns no client', async () => {
  const connect = async () => undefined as unknown as FtpClient // Type hack
  const action = {
    type: 'GET',
    payload: { type: 'entry' },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'badrequest', ret.error)
  assert.equal(typeof ret.error, 'string')
})

test('should return noaction for SET action', async () => {
  const connect = async () => ({}) as unknown as FtpClient
  const action = {
    type: 'SET',
    payload: { type: 'entry', data: { id: 'ent1' } },
    meta: {
      options: {
        host: 'server.test',
        port: '22',
        uri: '/folder/entry1.json',
      },
    },
  }
  const connection = { status: 'ok', connect }

  const ret = await send(action, connection)

  assert.equal(ret.status, 'noaction', ret.error)
})

test.todo('should return badresponse when file is binary')
test.todo('should handle link type')
