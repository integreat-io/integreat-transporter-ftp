import type FtpClient from 'ssh2-sftp-client'
import type { SFTPWrapper, Stats } from 'ssh2'

const statHandle = (sftp: SFTPWrapper, handle: Buffer) =>
  new Promise<Stats>((resolve, reject) =>
    sftp.fstat(handle, (err, stats) => (err ? reject(err) : resolve(stats))),
  )

const openHandle = (sftp: SFTPWrapper, path: string, isDir: boolean) =>
  new Promise<Buffer>((resolve, reject) => {
    const callback = (err: Error | undefined, handle: Buffer) =>
      err ? reject(err) : resolve(handle)
    if (isDir) {
      sftp.opendir(path, callback)
    } else {
      sftp.open(path, 'r', callback)
    }
  })

/**
 * Opens `path` and runs FSTAT on the handle, which `ssh2-sftp-client` has no
 * method for.
 */
export async function fstat(client: FtpClient, path: string, isDir = false) {
  if (!client.sftp) {
    throw new Error('Client is not connected')
  }
  const handle = await openHandle(client.sftp, path, isDir)
  return statHandle(client.sftp, handle)
}
