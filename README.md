# bare-bonjour

Bonjour (mDNS and DNS-SD) service discovery for Bare. Advertise a service on the local network and browse for others, through the mDNS service each platform already runs.

```
npm i github:cayasso/bare-bonjour
```

Runs on iOS, macOS, Android, Linux and Windows. Elsewhere every advertisement and browser emits `error` with `SERVICE_UNAVAILABLE`.

## Usage

```js
const Bonjour = require('bare-bonjour')

const bonjour = new Bonjour()

const browser = bonjour.browse({ type: 'myapp' })

browser.on('up', (service) => {
  // { name, type: '_myapp._udp', host, addresses: ['192.168.1.20'], port: 4000, txt: { tag: 'a1b2' } }
})

browser.on('down', (service) => {
  // { name, type: '_myapp._udp' }
})

browser.on('error', (err) => {
  console.error(err.code, err.message)
})

const ad = bonjour.advertise({
  type: 'myapp',
  name: 'a1b2c3',
  port: 4000,
  txt: { tag: 'a1b2' }
})

ad.on('advertise', (name) => {
  // Advertised; name is the final name
})

ad.on('error', (err) => {
  console.error(err.code, err.message)
})

// When the app goes to the background and comes back
bonjour.suspend()
bonjour.resume()

bonjour.destroy()
```

## API

#### `const bonjour = new Bonjour([options])`

`options.platform` replaces the platform part, as tests do with a fake one.

#### `const ad = bonjour.advertise(options)`

Advertise a service. Options include:

```js
options = {
  // 1 to 15 letters, digits or hyphens. Pass your own: every app that keeps
  // the default sees the others' services.
  type: 'bare',
  protocol: 'udp', // or 'tcp'
  name, // 1 to 63 bytes of UTF-8, without '.', '\' or control characters
  port, // the port the service already listens on
  txt: {} // string values, at most 255 bytes per key=value
}
```

Bad options throw a `BonjourError`.

#### `ad.on('advertise', name)`

Emitted once the service is on the network, with its final name. The system may rename it on a conflict, then or later, and `advertise` fires again.

#### `ad.on('error', err)`

Emitted when advertising fails, at the start or later.

#### `ad.name`, `ad.type`, `ad.port`, `ad.txt`

#### `ad.destroy()`

Stop advertising.

#### `const browser = bonjour.browse([options])`

Browse for services. Options include:

```js
options = {
  type: 'bare',
  protocol: 'udp',
  // Sees each name before it is resolved. Return false to ignore it.
  filter: (name) => true
}
```

#### `browser.on('up', service)`

Emitted once a service resolves, and again when its addresses, port or txt change:

```js
service = { name, type, host, addresses, port, txt }
```

Only private and link-local addresses come through, at most 64 services at a time. The name and txt come from the network as sent: sanitise them before you show them.

#### `browser.on('down', service)`

Emitted with `{ name, type }` when a service goes away.

#### `browser.on('error', err)`

Emitted when browsing fails.

#### `browser.type`

#### `browser.destroy()`

Stop browsing.

#### `bonjour.suspend()`

Call it when the app goes to the background. Phones lose their sockets there, so the platform objects are dropped and every service that was up goes `down`.

#### `bonjour.resume()`

Call it when the app comes back. The same advertisements and browsers, and their listeners, start again.

#### `bonjour.suspended`

#### `bonjour.destroy()`

Destroy every advertisement and browser.

### Errors

Errors are `BonjourError`s, also exported as `Bonjour.BonjourError`, with one of these codes:

| Code                   | Meaning                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| `INVALID_TYPE`         | `type` or `protocol` is malformed                                  |
| `INVALID_NAME`         | `name` is malformed                                                |
| `INVALID_PORT`         | `port` isn't an integer from 1 to 65535                            |
| `INVALID_TXT`          | A txt key or value is malformed or too long                        |
| `LOCAL_NETWORK_DENIED` | The app may not use the local network                              |
| `SERVICE_UNAVAILABLE`  | The system's mDNS service is missing or gone: suspend, then resume |
| `ADVERTISE_FAILED`     | The system refused or lost the advertisement                       |
| `BROWSE_FAILED`        | The system refused or lost the browse                              |

A `filter` that isn't a function throws a `TypeError` instead.

## Platforms

- **iOS and macOS** use [`bare-bonjour-apple`](https://github.com/cayasso/bare-bonjour-apple). List every type in `NSBonjourServices` and say why in `NSLocalNetworkUsageDescription`:

  ```xml
  <key>NSBonjourServices</key>
  <array>
    <string>_myapp._udp</string>
  </array>
  <key>NSLocalNetworkUsageDescription</key>
  <string>Finds your other devices on this network.</string>
  ```

- **Android** uses [`bare-bonjour-android`](https://github.com/cayasso/bare-bonjour-android). It needs `INTERNET`, `ACCESS_NETWORK_STATE` and `CHANGE_WIFI_MULTICAST_STATE`, and `ACCESS_LOCAL_NETWORK` when targeting API 37 or later.
- **Linux** uses [`bare-bonjour-linux`](https://github.com/cayasso/bare-bonjour-linux), with `avahi-daemon` running.
- **Windows** uses [`bare-bonjour-windows`](https://github.com/cayasso/bare-bonjour-windows), on Windows 10 version 1809 or later.

## License

Apache-2.0
