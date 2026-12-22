const test = require('brittle')
const os = require('bare-os')
const { spawn } = require('bare-subprocess')
const { isCI, uniqueName } = require('./helpers')

test('the examples find each other', { skip: isCI, timeout: 30000 }, async (t) => {
  const name = uniqueName()

  const browser = example(t, 'browse.js', 'bbtest')
  const ad = example(t, 'advertise.js', name, 'bbtest')

  await ad.waitFor('advertising: ' + name)
  t.pass('advertise.js printed its name')

  await browser.waitFor('up: ' + name + ' ')
  t.pass('browse.js printed up')

  await ad.kill()

  await browser.waitFor('down: ' + name)
  t.pass('browse.js printed down once advertise.js was gone')
})

// Runs an example in a child Bare. waitFor(text) resolves once a line of its
// output starts with text.
function example(t, file, ...args) {
  const child = spawn(os.execPath(), [require.resolve('../example/' + file), ...args], {
    stdio: ['ignore', 'pipe', 'inherit']
  })

  const waiting = new Set()
  const exited = new Promise((resolve) => child.on('exit', resolve))

  let output = ''

  child.stdout.on('data', (data) => {
    output += data.toString()

    for (const wait of waiting) {
      if (!printed(output, wait.text)) continue

      waiting.delete(wait)
      wait.resolve()
    }
  })

  const run = {
    waitFor(text) {
      return new Promise((resolve) => {
        if (printed(output, text)) resolve()
        else waiting.add({ text, resolve })
      })
    },
    kill() {
      if (!child.killed && child.exitCode === null) child.kill()
      return exited
    }
  }

  t.teardown(() => run.kill())

  return run
}

function printed(output, text) {
  return output.split('\n').some((line) => line.startsWith(text))
}
