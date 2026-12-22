const test = require('brittle')
const Bonjour = require('..')
const { fake, collect, once } = require('./helpers')

const AD = { type: 'myapp', protocol: 'udp', name: 'a1b2', port: 4000 }

test('advertise passes on the name the platform settled on', (t) => {
  const platform = fake()
  const ad = new Bonjour({ platform }).advertise(AD)
  const names = collect(ad, 'advertise')

  platform.advertisers[0].emit('advertise', 'a1b2')
  platform.advertisers[0].emit('advertise', 'a1b2 (2)')

  t.alike(names, ['a1b2', 'a1b2 (2)'])
  t.is(ad.name, 'a1b2 (2)', 'name follows a rename')
})

test('errors from the platform advertiser are forwarded', (t) => {
  const platform = fake()
  const ad = new Bonjour({ platform }).advertise(AD)
  const errors = collect(ad, 'error')
  const err = new Error('a')

  platform.advertisers[0].emit('error', err)

  t.alike(errors, [err])
})

test('a start failure reaches a listener attached right after advertise()', async (t) => {
  const platform = fake()

  platform.Advertiser = class extends platform.Advertiser {
    constructor(opts) {
      super(opts)
      queueMicrotask(() => this.emit('error', new Error('LOCAL_NETWORK_DENIED: denied')))
    }
  }

  const bonjour = new Bonjour({ platform })
  const ad = bonjour.advertise(AD)

  const err = await once(ad, 'error')

  t.ok(err.message.startsWith('LOCAL_NETWORK_DENIED'))
  t.ok(bonjour._resources.has(ad), 'kept, so resume makes a new one')
})
