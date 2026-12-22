import { EventEmitter, EventMap } from 'bare-events'
import BonjourError from './errors'

export interface Service {
  /** As the network sent it: sanitise it before you show it. */
  name: string
  type: string
  host: string
  /** Only private addresses, never loopback. */
  addresses: string[]
  port: number
  txt: { [key: string]: string }
}

export interface BrowserEventMap extends EventMap {
  /** Once a service resolves, and again when its addresses, port or txt change. At most 64 services, 64 more waiting. */
  up: [service: Service]
  /** When a service that went up is gone, and for each one up on `suspend()`. */
  down: [service: Pick<Service, 'name' | 'type'>]
  error: [error: BonjourError]
}

export default class Browser extends EventEmitter<BrowserEventMap> {
  readonly type: string

  /** Stop browsing. No event fires after it. */
  destroy(): void
  [Symbol.dispose](): void
}
