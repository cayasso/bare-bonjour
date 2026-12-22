const test = require('brittle')
const Bonjour = require('..')
const { fake, collect } = require('./helpers')

function browse() {
  const platform = fake()
  const browser = new Bonjour({ platform }).browse({ type: 'myapp', protocol: 'udp' })

  return { platform, browser, underneath: platform.browsers[0] }
}

test('up passes each private range and drops public and loopback addresses', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  const allowed = [
    '10.0.0.1',
    '10.255.255.255',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.20',
    '169.254.10.20',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1%en0',
    'febf::1'
  ]

  const denied = [
    '8.8.8.8',
    '172.15.0.1',
    '172.32.0.1',
    '192.169.0.1',
    '127.0.0.1',
    '127.1.2.3',
    '::1',
    'fe80::1%lo0',
    'fe80::1%lo',
    '2001:db8::1',
    '::ffff:192.168.1.20',
    'fd::1',
    'fc::1',
    'fe8::1',
    'fc000::1',
    '0.0.0.0',
    '10.0.0',
    '10.0.0.1.5',
    'not an address',
    ''
  ]

  allowed.forEach((address, i) => underneath.up({ name: 'ok ' + i, addresses: [address] }))
  denied.forEach((address, i) => underneath.up({ name: 'no ' + i, addresses: [address] }))

  t.alike(
    ups.map((service) => service.addresses[0]),
    allowed
  )
})

test('up keeps only the allowed addresses of a mixed list', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  underneath.up({
    name: 'a1b2',
    addresses: ['127.0.0.1', '192.168.1.20', '8.8.8.8', 'fe80::1%lo0', 'fe80::1%en0', '::1']
  })

  t.alike(ups, [
    {
      name: 'a1b2',
      type: '_myapp._udp',
      host: '192.168.1.20',
      port: 4000,
      txt: {},
      addresses: ['192.168.1.20', 'fe80::1%en0']
    }
  ])
})

test('up names the first allowed address as host and the browsed type, never what the network sent', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  underneath.up({ name: 'internet', host: 'evil.example.com', addresses: ['8.8.8.8', '10.0.0.1'] })
  underneath.up({ name: 'address', host: '8.8.8.8', addresses: ['8.8.8.8', '10.0.0.2'] })
  underneath.up({ name: 'suffix', host: 'box.local.example.com', addresses: ['10.0.0.3'] })
  underneath.up({ name: 'none', host: null, addresses: ['10.0.0.4'] })
  underneath.up({ name: 'local', host: 'box.local.', addresses: ['10.0.0.5'] })
  underneath.up({ name: 'extra', type: '_other._tcp', extra: 'x', addresses: ['10.0.0.6'] })

  t.alike(
    ups.map((service) => service.host),
    ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4', '10.0.0.5', '10.0.0.6']
  )

  t.alike(ups[5], {
    name: 'extra',
    type: '_myapp._udp',
    host: '10.0.0.6',
    addresses: ['10.0.0.6'],
    port: 4000,
    txt: {}
  })
})

test('a service with no allowed address or bad fields never reaches up', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')

  underneath.up({ name: 'public', addresses: ['8.8.8.8', '1.1.1.1'] })
  underneath.up({ name: 'loopback', addresses: ['127.0.0.1', '::1'] })
  underneath.up({ name: 'none', addresses: [] })
  underneath.up({ name: 'é'.repeat(32), addresses: ['10.0.0.1'] })
  underneath.up({ name: 'port', addresses: ['10.0.0.1'], port: 0 })
  underneath.up({ name: 'txt', addresses: ['10.0.0.1'], txt: { k: 'x'.repeat(254) } })
  underneath.down('public')

  t.is(ups.length, 0)
  t.is(downs.length, 0, 'no down for what never went up')

  underneath.up({ name: 'moved', addresses: ['10.0.0.1'] })
  underneath.up({ name: 'moved', addresses: ['8.8.8.8'] })

  t.is(ups.length, 1)
  t.alike(downs, [{ name: 'moved', type: '_myapp._udp' }], 'moving to a public address is a down')
})

// As the README says: the app must sanitise them before it shows them.
test('up passes txt values as sent, control, bidi and zero-width characters included', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  const txt = { tag: '\u0000\u001b[2J\u2066x\u2069\ufeff' }

  underneath.up({ name: 'Ana\u202egnp\u200b', addresses: ['10.0.0.1'], txt })

  t.is(ups[0]?.name, 'Ana\u202egnp\u200b', 'bidi and zero-width characters stay in a name')
  t.alike(ups[0]?.txt, txt)
})

test('a name with a ".", a "\\" or a control character never reaches up', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  for (const name of ['gnp.exe', 'a\\b', 'bell\u0007']) {
    underneath.up({ name, addresses: ['10.0.0.1'] })
  }

  t.is(ups.length, 0)
})

test('the 65th service waits and goes up with its latest record once a slot frees', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')

  for (let i = 0; i < 64; i++) underneath.up({ name: 's' + i, addresses: ['10.0.0.1'] })

  underneath.up({ name: 'late', addresses: ['10.0.0.2'] })
  underneath.up({ name: 'late', addresses: ['10.0.0.3'] })

  t.is(ups.length, 64)
  t.absent(
    ups.some((service) => service.name === 'late'),
    'the 65th waits'
  )

  underneath.up({ name: 's0', addresses: ['10.0.0.2'] })
  t.is(ups.length, 65, 'a known service still updates')

  // The platforms report a service again only when it changes, so the slot
  // goes to the waiting one without a new up underneath.
  underneath.down('s1')

  t.alike(downs, [{ name: 's1', type: '_myapp._udp' }])
  t.alike(ups.at(-1), {
    name: 'late',
    type: '_myapp._udp',
    host: '10.0.0.3',
    addresses: ['10.0.0.3'],
    port: 4000,
    txt: {}
  })
})

test('at most 64 services wait, and the longest waiting goes up first', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')

  for (let i = 0; i < 64; i++) underneath.up({ name: 's' + i, addresses: ['10.0.0.1'] })
  for (let i = 0; i < 65; i++) underneath.up({ name: 'w' + i, addresses: ['10.0.0.1'] })

  underneath.down('w1')
  underneath.up({ name: 'w1', addresses: ['10.0.0.1'] })
  underneath.down('w2')
  underneath.up({ name: 'w0', addresses: ['10.0.0.2'] })

  t.is(downs.length, 0, 'no down for a waiting service')

  for (let i = 0; i < 64; i++) underneath.down('s' + i)

  const expected = ['w0', ...Array.from({ length: 61 }, (_, i) => 'w' + (i + 3)), 'w1']

  t.alike(
    ups.slice(64).map((service) => service.name),
    expected,
    'in the order first seen, a service that left and came back at the end'
  )
  t.is(ups[64]?.host, '10.0.0.2', 'with its latest record')
  t.absent(
    ups.some((service) => service.name === 'w64' || service.name === 'w2'),
    'not one over the bound, nor one that left'
  )
})

test('suspend gives down for every service that was up, and destroy gives none', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const browser = bonjour.browse()
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')

  for (let i = 0; i < 65; i++) platform.browsers[0].up({ name: 's' + i, addresses: ['10.0.0.1'] })

  bonjour.suspend()

  t.alike(
    downs.map((service) => service.name),
    Array.from({ length: 64 }, (_, i) => 's' + i),
    'every one that went up'
  )
  t.ok(
    downs.every((service) => service.type === '_bare._udp'),
    'with the browsed type'
  )

  bonjour.resume()

  platform.browsers[1].up({ name: 's0', addresses: ['10.0.0.1'] })
  t.is(ups.at(-1).name, 's0', 'up again after resume')

  browser.destroy()
  t.is(downs.length, 64, 'no down on destroy')
})

test('suspend forgets the services, so they count again after resume', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const browser = bonjour.browse()
  const ups = collect(browser, 'up')

  for (let i = 0; i < 64; i++) platform.browsers[0].up({ name: 's' + i, addresses: ['10.0.0.1'] })

  bonjour.suspend()
  bonjour.resume()

  platform.browsers[1].up({ name: 'new', addresses: ['10.0.0.1'] })

  t.is(ups.at(-1).name, 'new', 'the cap starts over')
})

test('errors from the platform browser are forwarded', (t) => {
  const { browser, underneath } = browse()
  const errors = collect(browser, 'error')
  const err = new Error('b')

  underneath.emit('error', err)

  t.alike(errors, [err])
})

test('a listener attached right after browse() hears the first up', async (t) => {
  const platform = fake()

  platform.Browser = class extends platform.Browser {
    constructor(opts) {
      super(opts)
      queueMicrotask(() => this.up({ name: 'early', addresses: ['10.0.0.1'] }))
    }
  }

  const browser = new Bonjour({ platform }).browse()
  const ups = collect(browser, 'up')

  await new Promise(queueMicrotask)

  t.alike(
    ups.map((service) => service.name),
    ['early']
  )
})

test('overlapping browsers share one browse and get their own copies', async (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const a = bonjour.browse({ type: 'myapp' })
  const [source] = platform.browsers
  const first = collect(a, 'up')

  source.up({ name: 'a', addresses: ['10.0.0.1'], txt: { app: 'one' } })
  first[0].addresses[0] = 'changed'
  first[0].txt.app = 'changed'

  const b = bonjour.browse({ type: 'myapp' })
  const second = collect(b, 'up')
  const gone = collect(b, 'down')

  t.is(platform.browsers.length, 1)
  t.is(second.length, 0)

  await new Promise(queueMicrotask)

  t.alike(second[0]?.addresses, ['10.0.0.1'])
  t.alike(second[0]?.txt, { app: 'one' })

  a.destroy()
  t.absent(source.destroyed)

  source.up({ name: 'a', addresses: ['10.0.0.2'] })
  t.is(second[1]?.host, '10.0.0.2')

  source.down('a')
  t.alike(gone, [{ name: 'a', type: '_myapp._udp' }])

  b.destroy()
  t.ok(source.destroyed)

  bonjour.browse({ type: 'myapp' })
  t.is(platform.browsers.length, 2, 'no cache after the last browser leaves')

  bonjour.destroy()
})

test('a pending replay skips services that left and records already sent', async (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  bonjour.browse()
  const [source] = platform.browsers

  source.up({ name: 'one', addresses: ['10.0.0.1'] })
  source.up({ name: 'two', addresses: ['10.0.0.2'] })

  const b = bonjour.browse()
  const ups = collect(b, 'up')
  const downs = collect(b, 'down')
  const c = bonjour.browse()
  const late = collect(c, 'up')

  c.destroy()
  source.down('one')
  source.up({ name: 'two', addresses: ['10.0.0.3'] })

  await new Promise(queueMicrotask)

  t.is(late.length, 0)
  t.is(downs.length, 0)
  t.alike(
    ups.map((record) => record.host),
    ['10.0.0.3']
  )

  bonjour.suspend()
  t.alike(downs, [{ name: 'two', type: '_bare._udp' }])

  bonjour.resume()
  t.is(platform.browsers.length, 2)

  platform.browsers.at(-1).up({ name: 'new', addresses: ['10.0.0.4'] })
  t.is(ups.at(-1)?.name, 'new')

  bonjour.destroy()
})

test('filters, protocols, Bonjour instances and failed browses never share a browse', (t) => {
  const platform = fake()
  const a = new Bonjour({ platform })
  const b = new Bonjour({ platform })
  const first = a.browse()
  const filter = () => false

  a.browse({ protocol: 'tcp' })
  a.browse({ type: 'other' })
  b.browse()
  a.browse({ filter })
  a.browse({ filter })

  t.is(platform.browsers.length, 6)

  const errors = collect(first, 'error')
  const second = collect(a.browse(), 'error')

  platform.browsers[0].emit('error', new Error('gone'))

  t.is(errors.length, 1)
  t.is(second.length, 1)

  a.browse()
  t.is(platform.browsers.length, 7)

  a.destroy()
  b.destroy()
})

test('a failed platform constructor leaves nothing to bring back', (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })

  platform.Browser = class {
    constructor() {
      throw new Error('unavailable')
    }
  }

  t.exception(() => bonjour.browse(), /unavailable/)
  t.is(bonjour._resources.size, 0)

  bonjour.destroy()
})

test('an invalid IPv4 octet is never an allowed host', (t) => {
  const { browser, underneath } = browse()
  const ups = collect(browser, 'up')

  underneath.up({ name: 'test', addresses: ['10.256.0.2', '192.168.2.999', '172.29.0.255'] })

  t.alike(ups[0]?.addresses, ['172.29.0.255'])
})

test('suspend, destroy and error cancel pending delivery to a new browser', async (t) => {
  for (const action of ['suspend', 'destroy', 'error']) {
    const platform = fake()
    const bonjour = new Bonjour({ platform })
    const a = bonjour.browse()
    const [source] = platform.browsers

    source.up({ name: 'first', addresses: ['10.0.0.1'] })

    const b = bonjour.browse()
    const up = collect(b, 'up')
    const down = collect(b, 'down')

    if (action === 'error') {
      collect(a, 'error')
      collect(b, 'error')
      source.emit('error', new Error('gone'))
    } else {
      bonjour[action]()
    }

    await new Promise(queueMicrotask)

    t.is(up.length + down.length, 0, action)

    bonjour.destroy()
  }
})

test('replay has the same bound and order as a live browse', async (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  bonjour.browse()
  const [source] = platform.browsers

  for (let i = 0; i < 65; i++) source.up({ name: 's' + i, addresses: ['10.0.0.1'] })

  const browser = bonjour.browse()
  const ups = collect(browser, 'up')
  const downs = collect(browser, 'down')

  await new Promise(queueMicrotask)

  t.is(ups.length, 64)
  t.is(ups[63].name, 's63')

  source.down('s0')

  t.is(downs[0].name, 's0')
  t.is(ups[64].name, 's64')

  bonjour.destroy()
})

test('a listener can destroy the Bonjour instance during replay', async (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  bonjour.browse()
  const [source] = platform.browsers

  source.up({ name: 'one', addresses: ['10.0.0.1'] })
  source.up({ name: 'two', addresses: ['10.0.0.2'] })

  const browser = bonjour.browse()
  const up = collect(browser, 'up')
  browser.on('up', () => bonjour.destroy())

  await new Promise(queueMicrotask)

  t.is(up.length, 1)
  t.ok(source.destroyed)
})

test('a browser created in an up listener gets the current services in order', async (t) => {
  const platform = fake()
  const bonjour = new Bonjour({ platform })
  const first = bonjour.browse()
  const [source] = platform.browsers

  source.up({ name: 'one', addresses: ['10.0.0.1'] })

  let ups
  first.once('up', () => {
    ups = collect(bonjour.browse(), 'up')
  })

  source.up({ name: 'two', addresses: ['10.0.0.2'] })
  t.is(ups.length, 0)

  await new Promise(queueMicrotask)

  t.alike(
    ups.map((service) => service.name),
    ['one', 'two']
  )

  bonjour.destroy()
})
