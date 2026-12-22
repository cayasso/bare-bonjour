import { EventEmitter, EventMap } from 'bare-events'
import BonjourError from './errors'

export interface AdvertiserEventMap extends EventMap {
  /** Advertised under `name`, and again whenever a conflict renames the service. */
  advertise: [name: string]
  error: [error: BonjourError]
}

export default class Advertiser extends EventEmitter<AdvertiserEventMap> {
  /** `_<service>._udp` or `_<service>._tcp`. */
  readonly type: string
  /** The name the system settled on, which a conflict may change. */
  readonly name: string
  readonly port: number
  readonly txt: { [key: string]: string }

  /** Stop advertising. No event fires after it. */
  destroy(): void
  [Symbol.dispose](): void
}
