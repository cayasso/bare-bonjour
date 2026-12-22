# Examples

Run with [Bare](https://github.com/holepunchto/bare), on two machines on the same Wi-Fi or in two terminals on one. Both run until Ctrl+C.

## browse.js

Browses for a type and prints every service that comes up or goes down. The quickest way to tell whether discovery works on this network at all.

```
bare example/browse.js [type]
```

The type defaults to `bare`, as in `_bare._udp`.

## advertise.js

Advertises a service on port 4000 and prints the name it settled on, which a conflict may change. Nothing listens on the port: it shows discovery only.

```
bare example/advertise.js [name] [type]
```

The name defaults to `bare-example` and the type to `bare`. Run `browse.js` with the same type to see it come up, and stop this one to see it go down.
