const EventEmitter = require('bare-events')

// A platform object that suspend and resume replace underneath, so that the
// caller keeps one object and its listeners.
module.exports = class Resource extends EventEmitter {
  constructor(bonjour, create, events) {
    super()

    this._bonjour = bonjour
    this._create = create
    this._events = events
    this._platform = null
    this._destroyed = false

    if (!bonjour.suspended) this._resume()
    bonjour._resources.add(this)
  }

  destroy() {
    if (this._destroyed) return
    this._destroyed = true

    this._bonjour._resources.delete(this)
    this._suspend()
  }

  [Symbol.dispose]() {
    this.destroy()
  }

  _suspend() {
    if (this._platform === null) return

    const platform = this._platform
    this._platform = null
    platform.destroy()
  }

  // Only the current platform object is heard.
  _resume() {
    const platform = this._create()

    for (const name of this._events) {
      const handle = this['_on' + name]
      platform.on(name, (value) => {
        if (platform === this._platform) handle.call(this, value)
      })
    }

    this._platform = platform
  }

  _onerror(err) {
    this.emit('error', err)
  }
}
