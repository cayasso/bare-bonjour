const Advertiser = require('./advertiser')
const Browser = require('./browser')
const { checkName, checkPort, checkTxt, checkBoolean, checkFunction } = require('./check')
const errors = require('./errors')

// Input is checked here before anything is made, and again by the platform
// objects underneath.
module.exports = class Bonjour {
  constructor(opts = {}) {
    const { platform = require('#platform') } = opts

    this.suspended = false

    this._platform = platform
    this._resources = new Set()
    this._browsers = new Map()
  }

  advertise(opts = {}) {
    const { name, port, txt = {}, unique = false } = opts
    const type = toType(opts)

    checkName(name, 'name')
    checkPort(port, 'port')
    checkTxt(txt, 'txt')
    checkBoolean(unique, 'unique')

    return new Advertiser(this, { type, name, port, txt, unique })
  }

  browse(opts = {}) {
    const { filter } = opts
    const type = toType(opts)

    if (filter !== undefined) checkFunction(filter, 'filter')

    return new Browser(this, { type, filter })
  }

  // Phones lose their sockets, and their link to the system's mDNS service,
  // while suspended: destroy the platform objects and make new ones on resume.
  suspend() {
    if (this.suspended) return
    this.suspended = true

    for (const resource of this._resources) resource._suspend()
  }

  resume() {
    if (!this.suspended) return
    this.suspended = false

    for (const resource of this._resources) resource._resume()
  }

  destroy() {
    for (const resource of this._resources) resource.destroy()
  }

  [Symbol.dispose]() {
    this.destroy()
  }
}

// Defaults to `_bare._udp`, the UDX transport every Bare app shares.
function toType({ type = 'bare', protocol = 'udp' }) {
  if (protocol !== 'tcp' && protocol !== 'udp') {
    throw errors.INVALID_TYPE("protocol must be 'tcp' or 'udp'")
  }

  if (typeof type !== 'string' || !/^[A-Za-z0-9-]{1,15}$/.test(type)) {
    throw errors.INVALID_TYPE('type must be 1 to 15 letters, digits or hyphens')
  }

  return `_${type}._${protocol}`
}
