const Bonjour = require('..')

const bonjour = new Bonjour()

// Nothing listens on the port: this shows discovery only.
const ad = bonjour.advertise({
  name: Bare.argv[2] || 'bare-example',
  type: Bare.argv[3] || 'bare',
  port: 4000
})

ad.on('advertise', (name) => console.log('advertising:', name))

ad.on('error', (err) => console.error('error:', err.message))
