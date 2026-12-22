const Resource = require('./resource')

module.exports = class Advertiser extends Resource {
  constructor(bonjour, opts) {
    super(bonjour, () => new bonjour._platform.Advertiser(opts), ['advertise', 'error'])

    this.type = opts.type
    this.name = opts.name
    this.port = opts.port
    this.txt = opts.txt
  }

  // The name the system settled on, which a conflict can change.
  _onadvertise(name) {
    this.name = name
    this.emit('advertise', name)
  }
}
