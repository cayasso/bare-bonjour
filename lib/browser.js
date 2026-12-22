const EventEmitter = require('bare-events')
const Resource = require('./resource')
const { checkName, checkPort, checkTxt } = require('./check')

const MAX_SERVICES = 64
const MAX_WAITING = 64

// Browsers of the same type can use one live platform browse. A filter is
// caller code that runs before resolution, so filtered browses stay private.
module.exports = class Browser extends EventEmitter {
  constructor(bonjour, opts) {
    super()
    this.type = opts.type
    this._seen = new Set()

    const shared = opts.filter === undefined
    const current = shared && bonjour._browsers.get(this.type)
    const browse = current || new Browse(bonjour, opts)
    if (shared && !current) bonjour._browsers.set(this.type, browse)

    this._browse = browse
    browse.clients.add(this)

    // Allow listeners to attach. A service can update or leave before then.
    if (current && current.services.size) {
      queueMicrotask(() => {
        if (bonjour._browsers.get(this.type) !== current) return
        for (const service of current.services.values()) {
          if (!this._browse) break
          if (!this._seen.has(service.name)) this._up(service)
        }
      })
    }
  }

  destroy() {
    if (!this._browse) return
    const browse = this._browse
    this._browse = null
    browse.clients.delete(this)
    if (!browse.clients.size) browse.destroy()
  }

  [Symbol.dispose]() {
    this.destroy()
  }

  _up(service) {
    this._seen.add(service.name)
    if (!this._browse.shared) return this.emit('up', service)
    const { addresses, txt } = service
    this.emit('up', { ...service, addresses: addresses.slice(), txt: { ...txt } })
  }

  _down(name) {
    if (this._seen.delete(name)) this.emit('down', { name, type: this.type })
  }
}

class Browse extends Resource {
  constructor(bonjour, opts) {
    super(bonjour, () => new bonjour._platform.Browser(opts), ['up', 'down', 'error'])

    this.type = opts.type
    this.shared = opts.filter === undefined
    this.clients = new Set()
    this.services = new Map()
    // A freed slot goes to the longest waiting, with its latest record.
    this._waiting = new Map()
  }

  _unshare() {
    const browsers = this._bonjour._browsers
    if (browsers.get(this.type) === this) browsers.delete(this.type)
  }

  destroy() {
    this._unshare()
    for (const client of this.clients) client._browse = null
    this.clients.clear()
    super.destroy()
  }

  _onerror(err) {
    this._unshare()
    for (const client of this.clients) client.emit('error', err)
  }

  _suspend() {
    super._suspend()
    this._waiting.clear()
    this.services.clear()
    for (const client of this.clients) {
      for (const name of client._seen) client._down(name)
    }
  }

  _onup(service) {
    const { name, port, txt } = service
    const full = this.services.size >= MAX_SERVICES && !this.services.has(name)
    if (full && this._waiting.size >= MAX_WAITING && !this._waiting.has(name)) return

    if (!isValid(service)) return this._ondown(service)

    const addresses = service.addresses.filter(isAllowed)
    if (addresses.length === 0) return this._ondown(service)

    const up = { name, type: this.type, host: addresses[0], addresses, port, txt }
    if (full) this._waiting.set(name, up)
    else this._up(up)
  }

  _ondown({ name }) {
    if (this._waiting.delete(name) || !this.services.delete(name)) return
    for (const client of this.clients) client._down(name)

    // Empty if a listener suspended or destroyed us.
    if (!this._waiting.size || this.services.size >= MAX_SERVICES) return
    const next = this._waiting.values().next().value
    this._waiting.delete(next.name)
    this._up(next)
  }

  _up(up) {
    this.services.set(up.name, up)
    // A browser created by a listener gets this record in its ordered replay.
    for (const client of [...this.clients]) {
      if (this.services.get(up.name) !== up) break
      if (client._browse) client._up(up)
    }
  }
}

// A record advertise() would refuse is dropped.
function isValid({ name, port, txt, addresses }) {
  try {
    checkName(name, 'name')
    checkPort(port, 'port')
    checkTxt(txt, 'txt')
  } catch {
    return false
  }

  return Array.isArray(addresses)
}

// Private and link-local only. Match the leading bits of IPv6 explicitly:
// fd::1 is 00fd::1, outside fc00::/7.
const OCTET = '(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])'
const IPV4 = new RegExp(
  `^(?:10[.]${OCTET}|172[.](?:1[6-9]|2[0-9]|3[01])|192[.]168|169[.]254)[.]${OCTET}[.]${OCTET}$`
)
const IPV6 = /^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):[0-9a-f:]*(%[\w.-]+)?$/i

function isAllowed(address) {
  if (typeof address !== 'string') return false
  if (address[0] === '1') return IPV4.test(address)
  return IPV6.test(address) && !address.endsWith('%lo') && !address.endsWith('%lo0')
}
