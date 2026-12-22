const test = require('brittle')
const Bonjour = require('..')
const unsupported = require('../lib/unsupported')
const { once, collect } = require('./helpers')

test('without a platform part every object errors with SERVICE_UNAVAILABLE', async (t) => {
  const bonjour = new Bonjour({ platform: unsupported })

  const ad = bonjour.advertise({ name: 'a1b2', port: 4000 })
  const browser = bonjour.browse()

  const errors = await Promise.all([once(ad, 'error'), once(browser, 'error')])

  t.alike(
    errors.map((err) => err.code),
    ['SERVICE_UNAVAILABLE', 'SERVICE_UNAVAILABLE']
  )
  t.is(ad.name, 'a1b2')

  bonjour.destroy()
})

test('an unsupported object destroyed right after new emits nothing', async (t) => {
  const ad = new unsupported.Advertiser()
  const errors = collect(ad, 'error')

  ad.destroy()

  // The error was queued in the constructor, so it has run by now.
  await new Promise(queueMicrotask)

  t.is(errors.length, 0)
})
