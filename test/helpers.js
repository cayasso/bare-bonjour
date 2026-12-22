const EventEmitter = require('bare-events')
const os = require('bare-os')
const fs = require('bare-fs')

exports.isCI = !!os.getEnv('CI')

exports.TYPE = '_bbtest._udp'

exports.uniqueName = function uniqueName(prefix = 'bbtest-') {
  return prefix + Math.random().toString(16).slice(2, 10)
}

// Resolves with the first event that passes filter. The test's own timeout
// bounds the wait.
exports.once = function once(emitter, name, filter = () => true) {
  return new Promise((resolve) => {
    emitter.on(name, function listener(value) {
      if (!filter(value)) return

      emitter.off(name, listener)
      resolve(value)
    })
  })
}

// Collects every event the emitter fires from now on.
exports.collect = function collect(emitter, name) {
  const events = []
  emitter.on(name, (value) => events.push(value))
  return events
}

// The descriptors this process holds open, where the platform lists them.
exports.openDescriptors = function openDescriptors() {
  for (const dir of ['/dev/fd', '/proc/self/fd']) {
    try {
      return fs.readdirSync(dir).length
    } catch {}
  }

  return -1
}

// A platform part that does nothing on its own: tests drive it.
exports.fake = function fake() {
  const platform = { advertisers: [], browsers: [] }

  class Fake extends EventEmitter {
    constructor(opts) {
      super()
      Object.assign(this, opts)
      this.destroyed = false
    }

    destroy() {
      this.destroyed = true
    }
  }

  platform.Advertiser = class FakeAdvertiser extends Fake {
    constructor(opts) {
      super(opts)
      platform.advertisers.push(this)
    }
  }

  platform.Browser = class FakeBrowser extends Fake {
    constructor(opts) {
      super(opts)
      platform.browsers.push(this)
    }

    up(service) {
      this.emit('up', { type: this.type, host: 'h.local', port: 4000, txt: {}, ...service })
    }

    down(name) {
      this.emit('down', { name, type: this.type })
    }
  }

  return platform
}
