import FtpClient, { type FileInfo } from 'ssh2-sftp-client'
import debug from 'debug'
import type { Action, Response } from 'integreat'
import type { Connection } from './types.js'

const logInfo = debug('integreat:transporter:ftp')

function mapType(type: string) {
  switch (type) {
    case '-':
      return 'file'
    case 'd':
      return 'dir'
    case 'l':
      return 'link'
    default:
      return 'unknown'
  }
}

const removeTrailingSlash = (path: string) =>
  path.endsWith('/') ? path.slice(0, -1) : path

const prepareFileData =
  (path: string) =>
  ({ name, type, size, modifyTime }: FileInfo) => ({
    id: `${removeTrailingSlash(path)}/${name}`,
    name,
    type: mapType(type),
    size,
    updatedAt: modifyTime,
  })

async function fetchDirectory(path: string, client: FtpClient) {
  const data = await client.list(path)
  return { status: 'ok', data: data.map(prepareFileData(path)) }
}

async function fetchFile(path: string, client: FtpClient) {
  const buffer = await client.get(path)
  const data = buffer.toString()
  return { status: 'ok', data }
}

async function fetchByType(uri: string, client: FtpClient): Promise<Response> {
  const fileType = await client.exists(uri)
  switch (fileType) {
    case false: {
      const error = `Could not find '${uri}'`
      logInfo(error)
      return { status: 'notfound', error }
    }
    case 'd': {
      logInfo(`Fetch FTP directory ${uri}`)
      const response = await fetchDirectory(uri, client)
      logInfo(`Fetched FTP directory ${uri}: ${JSON.stringify(response.data)}`)
      return response
    }
    case '-': {
      logInfo(`Fetch FTP file ${uri}`)
      const response = await fetchFile(uri, client)
      logInfo(`Fetched FTP file ${uri}: ${JSON.stringify(response.data)}`)
      return response
    }
    default: {
      const error = `FTP returned unknown file type '${fileType}'`
      logInfo(error)
      return { status: 'badresponse', error }
    }
  }
}

export default async function send(
  action: Action,
  connection: Connection | null,
): Promise<Response> {
  if (action.type !== 'GET') {
    const error = `FTP only supports GET for now. Attempted ${action.type}`
    logInfo(error)
    return { status: 'noaction', error }
  }

  if (connection?.status !== 'ok' || typeof connection.connect !== 'function') {
    const error = 'FTP transporter requires a connection'
    logInfo(error)
    return { status: 'badrequest', error }
  }

  if (!action.meta?.options) {
    const error = 'FTP transporter requires an options object'
    logInfo(error)
    return { status: 'badrequest', error }
  }

  const { uri } = action.meta.options
  if (typeof uri !== 'string') {
    const error = 'FTP transporter requires a uri'
    logInfo(error)
    return { status: 'badrequest', error }
  }

  const client = await connection.connect(action.meta?.auth ?? null)
  if (!client) {
    const error = 'Could not connect to FTP server'
    logInfo(error)
    return { status: 'badrequest', error }
  }

  try {
    return await fetchByType(uri, client)
  } finally {
    await client.end()
  }
}
