import Advertiser from './advertiser'
import Browser from './browser'

export interface BonjourOptions {
  /** The platform part to use, for tests; by default the one for this platform. */
  platform?: { Advertiser: unknown; Browser: unknown }
}

export interface AdvertiseOptions {
  /** 1 to 15 letters, digits or hyphens, as in `myapp`. Defaults to `bare`. */
  type?: string
  /** Defaults to `udp`. */
  protocol?: 'udp' | 'tcp'
  /** At most 63 bytes of UTF-8. */
  name: string
  port: number
  /** String values, at most 255 bytes per `key=value` entry. */
  txt?: { [key: string]: string }
  /** Skip initial mDNS probing when the caller guarantees the name is unique. */
  unique?: boolean
}

export interface BrowseOptions {
  type?: string
  protocol?: 'udp' | 'tcp'
  /** Called with each name as soon as it's seen. `false` ignores the name. */
  filter?: (name: string) => unknown
}

export default class Bonjour {
  constructor(opts?: BonjourOptions)

  readonly suspended: boolean

  /** Starts advertising at once. Bad options throw. */
  advertise(opts: AdvertiseOptions): Advertiser
  /** Starts browsing at once. Bad options throw. */
  browse(opts?: BrowseOptions): Browser

  /** Destroy the platform objects underneath; browsers emit `down` for what was up. */
  suspend(): void
  /** Make new platform objects with the same options. */
  resume(): void
  /** Destroy every advertiser and browser. */
  destroy(): void
  [Symbol.dispose](): void
}
