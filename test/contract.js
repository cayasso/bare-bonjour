const test = require('brittle')
const { isCI, TYPE, uniqueName, once, collect, openDescriptors } = require('./helpers')

// The behaviour every platform's Advertiser and Browser share, run against the
// real platform part where there is one. It needs a network, so CI skips it.
module.exports = function contract(label, { Advertiser, Browser }) {
  const opts = { skip: isCI, timeout: 20000 }

  test(label + ': advertise then browse gives up with the service', opts, async (t) => {
    const browser = createBrowser(t)
    const ad = createAdvertiser(t, { port: 4321, txt: { tag: 'a1b2' } })

    const service = await up(browser, ad.name)

    t.is(service.name, ad.name)
    t.is(service.type, TYPE)
    t.is(service.port, 4321)
    t.alike(service.txt, { tag: 'a1b2' })
    t.ok(typeof service.host === 'string' && service.host.length > 0, 'has a host')
    t.ok(service.addresses.length > 0, 'has an address')
    t.ok(
      service.addresses.every((address) => typeof address === 'string'),
      'addresses are strings'
    )
  })

  test(label + ': advertise fires with the final name', opts, async (t) => {
    const name = uniqueName()
    const ad = createAdvertiser(t, { name })

    t.is(await once(ad, 'advertise'), name)
    t.is(ad.name, name)
  })

  test(label + ': destroy gives down', opts, async (t) => {
    const browser = createBrowser(t)
    const ad = createAdvertiser(t)

    await up(browser, ad.name)

    const gone = down(browser, ad.name)

    ad.destroy()

    t.alike(await gone, { name: ad.name, type: TYPE })
  })

  test(label + ': two services at once', opts, async (t) => {
    const browser = createBrowser(t)
    const a = createAdvertiser(t, { port: 4001 })
    const b = createAdvertiser(t, { port: 4002 })

    const [x, y] = await Promise.all([up(browser, a.name), up(browser, b.name)])

    t.is(x.port, 4001)
    t.is(y.port, 4002)
  })

  test(label + ': two browsers at once', opts, async (t) => {
    const a = createBrowser(t)
    const b = createBrowser(t)
    const ad = createAdvertiser(t)

    const [x, y] = await Promise.all([up(a, ad.name), up(b, ad.name)])

    t.is(x.name, ad.name)
    t.is(y.name, ad.name)
  })

  test(label + ': a browser made after the advertisement finds it', opts, async (t) => {
    const ad = createAdvertiser(t)

    await once(ad, 'advertise')

    const browser = createBrowser(t)

    t.is((await up(browser, ad.name)).name, ad.name)
  })

  test(label + ': a UTF-8 name', opts, async (t) => {
    const browser = createBrowser(t)
    const ad = createAdvertiser(t, { name: uniqueName('Salón de Ana 😀 ') })

    t.is((await up(browser, ad.name)).name, ad.name)
  })

  test(label + ': txt with an empty value and several keys', opts, async (t) => {
    const txt = { a: '1', empty: '', long: 'x'.repeat(200), utf8: 'ñü€' }
    const browser = createBrowser(t)
    const ad = createAdvertiser(t, { txt })

    t.alike((await up(browser, ad.name)).txt, txt)
  })

  test(label + ': filter keeps a refused name from coming up', opts, async (t) => {
    const kept = createAdvertiser(t)
    const refused = createAdvertiser(t)

    let onrefused
    const asked = new Promise((resolve) => (onrefused = resolve))

    const browser = createBrowser(t, {
      filter(name) {
        if (name !== refused.name) return true

        onrefused()
        return false
      }
    })

    const ups = collect(browser, 'up')

    await Promise.all([up(browser, kept.name), asked])

    t.absent(
      ups.some((service) => service.name === refused.name),
      'the refused name never came up'
    )
  })

  test(label + ': double destroy does not crash', opts, async (t) => {
    const ad = createAdvertiser(t)
    const browser = createBrowser(t)

    await once(ad, 'advertise')

    ad.destroy()
    browser.destroy()

    t.execution(() => ad.destroy())
    t.execution(() => browser.destroy())
  })

  test(label + ': destroy right after new emits nothing', opts, async (t) => {
    const ad = new Advertiser({ type: TYPE, name: uniqueName(), port: 4000 })
    const browser = new Browser({ type: TYPE })

    const events = [
      ...['advertise', 'error'].map((name) => collect(ad, name)),
      ...['up', 'down', 'error'].map((name) => collect(browser, name))
    ]

    ad.destroy()
    browser.destroy()

    // A live pair runs a whole advertisement, which the first would have
    // finished in too.
    const witness = createBrowser(t)
    const other = createAdvertiser(t)

    await up(witness, other.name)

    t.is(events.flat().length, 0)
  })

  test(label + ': no events after destroy', opts, async (t) => {
    const browser = new Browser({ type: TYPE })
    const witness = createBrowser(t)

    browser.destroy()

    // Count from here on: before destroy() it may hear other services of this type.
    const events = ['up', 'down', 'error'].map((name) => collect(browser, name))

    const ad = createAdvertiser(t)

    await up(witness, ad.name)

    const gone = down(witness, ad.name)

    ad.destroy()

    await gone

    t.is(events.flat().length, 0, 'the destroyed browser heard nothing the live one did')
  })

  test(label + ': browsing and destroying leaks no descriptor', opts, async (t) => {
    const ad = createAdvertiser(t)

    // A first round, so that state made once per process already exists.
    const first = createBrowser(t)
    await up(first, ad.name)
    first.destroy()

    const before = openDescriptors()

    for (let i = 0; i < 3; i++) {
      const browser = createBrowser(t)
      await up(browser, ad.name)
      browser.destroy()
    }

    if (before === -1) t.comment('no descriptor list on this platform')
    else t.is(openDescriptors(), before, 'no descriptor left open')
  })

  function createAdvertiser(t, opts = {}) {
    const ad = new Advertiser({ type: TYPE, name: uniqueName(), port: 4000, ...opts })

    ad.on('error', (err) => t.fail(err.message))
    t.teardown(() => ad.destroy())

    return ad
  }

  function createBrowser(t, opts = {}) {
    const browser = new Browser({ type: TYPE, ...opts })

    browser.on('error', (err) => t.fail(err.message))
    t.teardown(() => browser.destroy())

    return browser
  }
}

function up(browser, name) {
  return once(browser, 'up', (service) => service.name === name)
}

function down(browser, name) {
  return once(browser, 'down', (service) => service.name === name)
}
