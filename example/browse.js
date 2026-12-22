const Bonjour = require('..')

const bonjour = new Bonjour()

const browser = bonjour.browse({ type: Bare.argv[2] || 'bare' })

browser.on('up', (service) => {
  console.log(
    'up:',
    service.name,
    service.addresses.join(' '),
    service.port,
    JSON.stringify(service.txt)
  )
})

browser.on('down', (service) => console.log('down:', service.name))

browser.on('error', (err) => console.error('error:', err.message))
