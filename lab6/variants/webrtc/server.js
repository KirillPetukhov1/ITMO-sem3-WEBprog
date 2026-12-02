import { RTCPeerConnection } from 'werift'

export async function handle({ req, res, url, auth, connect, json, readBody }) {
  const offer = JSON.parse(await readBody(req, 65536))
  if (offer.type !== 'offer')
    throw Object.assign(new Error('Ожидалось SDP offer'), { status: 400 })

  const peer = new RTCPeerConnection({
    iceServers: [],
    iceUseIpv6: false,
    icePortRange: [41000, 41049],
    iceAdditionalHostAddresses: [process.env.ICE_PUBLIC_IP || '127.0.0.1'],
  })

  let cleanup
  let closed = false
  const close = () => {
    if (closed) return

    closed = true
    clearTimeout(deadline)
    cleanup?.()
    void peer.close()
  }

  const deadline = setTimeout(close, 30000)
  peer.connectionStateChange.subscribe((state) => {
    if (['disconnected', 'failed', 'closed'].includes(state)) close()
  })

  peer.onDataChannel.subscribe((channel) => {
    if (channel.label !== 'events') return close()

    const start = () => {
      if (cleanup || closed) return

      clearTimeout(deadline)
      cleanup = connect(
        url.searchParams.get('after'),
        auth,
        (value) => channel.send(JSON.stringify(value)),
        close,
      )
    }

    channel.stateChanged.subscribe((state) => {
      if (state === 'open') start()

      if (state === 'closed') close()
    })

    if (channel.readyState === 'open') start()
  })

  try {
    await peer.setRemoteDescription(offer)
    await peer.setLocalDescription(await peer.createAnswer())
    const { type, sdp } = peer.localDescription
    json(res, { type, sdp })
  } catch (error) {
    close()
    throw error
  }
}
