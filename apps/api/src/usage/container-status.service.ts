import { readFile } from 'node:fs/promises'
import { Injectable, Logger } from '@nestjs/common'
import { adminContainersSchema, type AdminContainers } from '@carplates/shared'

import { loadEnv } from '@/env.js'

/** Reads the file `infra/vps/container-status.sh` writes: the api has no Docker socket. */
@Injectable()
export class ContainerStatusService {
  private readonly logger = new Logger(ContainerStatusService.name)
  private readonly file = loadEnv().CONTAINER_STATUS_FILE

  async read(): Promise<AdminContainers | null> {
    if (!this.file) return null
    try {
      return adminContainersSchema.parse(JSON.parse(await readFile(this.file, 'utf8')))
    } catch (err) {
      this.logger.warn(`container status unreadable: ${String(err)}`)
      return null
    }
  }
}
