const test = require('brittle')
const Bonjour = require('..')
const { fake, collect } = require('./helpers')

const AD = { type: 'myapp', protocol: 'udp', name: 'a1b2', port: 4000 }

test('advertise and browse validate their options', (t) => {
  const bonjour = new Bonjour({ platform: fake() })

  t.execution(() => bonjour.advertise(AD))
  t.execution(() => bonjour.advertise({ ...AD, protocol: 'tcp' }))
  t.execution(() => bonjour.advertise({ ...AD, unique: true }))
  t.execution(() => bonjour.browse({ type: 'myapp', protocol: 'udp' }))

  for (const protocol of [null, '', 'sctp', 'UDP', '_udp']) {
    t.exception.all(
      () => bonjour.advertise({ ...AD, protocol }),
      /INVALID_TYPE/,
      'protocol ' + protocol
    )
    t.exception.all(
      () => bonjour.browse({ type: 'myapp', protocol }),
      /INVALID_TYPE/,
      'protocol ' + protocol
    )
  }

  for (const type of [null, '', '_myapp', 'my_app', 'my.app', 'a'.repeat(16), 'cé']) {
    t.exception.all(() => bonjour.advertise({ ...AD, type }), /INVALID_TYPE/, 'type ' + type)
    t.exception.all(() => bonjour.browse({ type, protocol: 'udp' }), /INVALID_TYPE/, 'type ' + type)
  }

  t.execution(() => bonjour.advertise({ ...AD, type: 'a'.repeat(15) }))

  t.exception.all(() => bonjour.advertise({ ...AD, name: 'é'.repeat(32) }), /INVALID_NAME/)
  t.exception.all(() => bonjour.advertise({ ...AD, port: '80' }), /INVALID_PORT/)
  t.exception.all(() => bonjour.advertise({ ...AD, txt: { 'a=b': 'c' } }), /INVALID_TXT/)
  t.exception.all(() => bonjour.advertise({ ...AD, unique: 'yes' }), TypeError)

  t.execution(() => bonjour.browse({ filter: () => true }))

  for (const filter of [null, 'name', {}, true]) {
    t.exception.all(() => bonjour.browse({ filter }), TypeError, 'filter ' + filter)
  }
})

test('type defaults to bare and protocol to udp', (t) => {
  const bonjour = new Bonjour({ platform: fake() })

  t.is(bonjour.browse().type, '_bare._udp')
  t.is(bonjour.browse({ type: 'myapp' }).type, '_myapp._udp')
  t.is(bonjour.browse({ protocol: 'tcp' }).type, '_bare._tcp')
  t.is(bonjour.advertise({ name: 'a1b2', port: 4000 }).type, '_bare._udp')
})

test('the platform objects get the full type and the options', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  bonjour.advertise({ ...AD, txt: { tag: 'x' }, unique: true })
  bonjour.browse({ type: 'myapp', protocol: 'tcp' })

  const [ad] = platform.advertisers
  const [browser] = platform.browsers

  t.alike(
    { type: ad.type, name: ad.name, port: ad.port, txt: ad.txt, unique: ad.unique },
    { type: '_myapp._udp', name: 'a1b2', port: 4000, txt: { tag: 'x' }, unique: true }
  )
  t.alike(
    { type: browser.type, filter: browser.filter },
    { type: '_myapp._tcp', filter: undefined }
  )
})

test('browse hands filter to the platform browser, and to the one made on resume', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const filter = (name) => name !== 'refused'
  const browser = bonjour.browse({ filter })
  const ups = collect(browser, 'up')

  bonjour.suspend()
  bonjour.resume()

  t.is(platform.browsers[0].filter, filter)
  t.is(platform.browsers[1].filter, filter)

  // The platform filters: what it passes on goes up.
  platform.browsers[1].up({ name: 'refused', addresses: ['10.0.0.1'] })
  t.is(ups.length, 1, 'not filtered again')
})

test('suspend then resume keeps the objects and listeners on new platform objects', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  const ad = bonjour.advertise(AD)
  const browser = bonjour.browse({ type: 'myapp', protocol: 'udp' })
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')
  const errors = collect(ad, 'error')

  browser.on('error', (err) => errors.push(err))

  platform.browsers[0].up({ name: 'a', addresses: ['10.0.0.1'] })

  bonjour.suspend()

  t.ok(bonjour.suspended)
  t.ok(platform.advertisers[0].destroyed, 'advertiser underneath destroyed')
  t.ok(platform.browsers[0].destroyed, 'browser underneath destroyed')
  t.alike(downs, [{ name: 'a', type: '_myapp._udp' }], 'what was up goes down')

  platform.browsers[0].up({ name: 'b', addresses: ['10.0.0.2'] })
  platform.browsers[0].down('a')
  platform.advertisers[0].emit('error', new Error('late'))

  t.is(ups.length, 1, 'nothing emitted while suspended')
  t.is(downs.length, 1)
  t.is(errors.length, 0)

  bonjour.resume()

  t.absent(bonjour.suspended)
  t.is(platform.advertisers.length, 2, 'a new advertiser underneath')
  t.is(platform.browsers.length, 2, 'a new browser underneath')
  t.alike(
    {
      type: platform.advertisers[1].type,
      name: platform.advertisers[1].name,
      port: platform.advertisers[1].port
    },
    { type: '_myapp._udp', name: 'a1b2', port: 4000 },
    'with the same options'
  )

  platform.browsers[1].up({ name: 'a', addresses: ['10.0.0.1'] })
  platform.advertisers[1].emit('error', new Error('new'))

  t.is(ups.length, 2, 'a service seen before goes up again')
  t.is(errors.length, 1, 'the same listener hears the new advertiser')
})

test('suspend twice and resume twice change nothing more', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  bonjour.browse()

  bonjour.resume()
  t.is(platform.browsers.length, 1, 'resume without suspend')

  bonjour.suspend()
  bonjour.suspend()
  bonjour.resume()
  bonjour.resume()

  t.is(platform.browsers.length, 2)
  t.absent(platform.browsers[1].destroyed)
})

test('an object made while suspended starts on resume', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  bonjour.suspend()

  const browser = bonjour.browse()
  t.is(platform.browsers.length, 0, 'nothing underneath while suspended')

  bonjour.resume()
  t.is(platform.browsers.length, 1)

  const ups = collect(browser, 'up')
  platform.browsers[0].up({ name: 'a', addresses: ['10.0.0.1'] })
  t.is(ups.length, 1)
})

test('an object destroyed while suspended is not brought back', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const ad = bonjour.advertise(AD)

  bonjour.suspend()
  ad.destroy()
  bonjour.resume()

  t.is(platform.advertisers.length, 1)
})

test('bonjour.destroy destroys everything', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  bonjour.advertise(AD)
  bonjour.browse({ type: 'myapp', protocol: 'udp' })
  bonjour.browse({ type: 'other', protocol: 'tcp' })

  bonjour.destroy()

  t.ok(
    platform.advertisers.every((ad) => ad.destroyed),
    'platform advertisers destroyed'
  )
  t.ok(
    platform.browsers.every((browser) => browser.destroyed),
    'platform browsers destroyed'
  )

  bonjour.suspend()
  bonjour.resume()

  t.is(platform.advertisers.length + platform.browsers.length, 3, 'nothing is brought back')
})

test('double destroy does not crash', (t) => {
  const bonjour = new Bonjour({ platform: fake() })
  const ad = bonjour.advertise(AD)
  const browser = bonjour.browse()

  ad.destroy()
  browser.destroy()

  t.execution(() => ad.destroy())
  t.execution(() => browser.destroy())
  t.execution(() => bonjour.destroy())
})

test('dispose destroys', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const ad = bonjour.advertise(AD)
  const browser = bonjour.browse()

  ad[Symbol.dispose]()
  browser[Symbol.dispose]()

  t.ok(platform.advertisers[0].destroyed)
  t.ok(platform.browsers[0].destroyed)

  bonjour.browse()
  bonjour[Symbol.dispose]()

  t.ok(platform.browsers[1].destroyed)
})

test('no events after destroy', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const ad = bonjour.advertise(AD)
  const browser = bonjour.browse()

  ad.destroy()
  browser.destroy()

  const events = [
    ...['advertise', 'error'].map((name) => collect(ad, name)),
    ...['up', 'down', 'error'].map((name) => collect(browser, name))
  ]

  platform.advertisers[0].emit('advertise', 'a1b2 (2)')
  platform.advertisers[0].emit('error', new Error('late'))
  platform.browsers[0].up({ name: 'a', addresses: ['10.0.0.1'] })
  platform.browsers[0].down('a')
  platform.browsers[0].emit('error', new Error('late'))

  t.is(events.flat().length, 0)
  t.is(ad.name, 'a1b2', 'the name stays')
})
