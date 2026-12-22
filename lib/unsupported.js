const EventEmitter = require('bare-events')
const errors = require('./errors')

// Where no platform part exists yet: every object fails at once.
class Unsupported extends EventEmitter {
  constructor() {
    super()

    this._destroyed = false

    queueMicrotask(() => {
      if (this._destroyed) return

      this.emit('error', errors.SERVICE_UNAVAILABLE('No mDNS service on ' + Bare.platform))
    })
  }

  destroy() {
    this._destroyed = true
  }
}

exports.Advertiser = Unsupported
exports.Browser = Unsupported
