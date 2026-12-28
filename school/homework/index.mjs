import {access} from './access.mjs'
import {web} from './web.mjs'
import {services} from './services.mjs'
import {servers} from './servers.mjs'
import {backups} from './backups.mjs'
import {disks} from './disks.mjs'
import {infrastructure} from './infrastructure.mjs'
import {business} from './business.mjs'

// Visible copy only. Resolve the original examples after applying the lab configuration.
export const homework={...access,...web,...services,...servers,...backups,...disks,...infrastructure,...business}
