const test = require('brittle')

require('./test/check')
require('./test/bonjour')
require('./test/advertiser')
require('./test/browser')
require('./test/unsupported')

// The examples spawn the Bare CLI with a script path. Run them on the host
// before the native harness loads this file from its app bundle.
if (require.main === module) require('./test/example')

// The shared contract, against the real platform part where there is one.
if (Bare.platform === 'darwin' || Bare.platform === 'ios' || Bare.platform === 'android') {
  require('./test/contract')(Bare.platform, require('#platform'))
}

// brittle only prints its plan on beforeExit, which a GUI runtime never emits.
test('exit', (t) => t.pass()).then(() => Bare.emit('beforeExit'))
