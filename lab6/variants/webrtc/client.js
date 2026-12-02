export async function open(query, receive, lost, signal) {
  const peer = new RTCPeerConnection({ iceServers: [] })
  signal.addEventListener('abort', () => peer.close(), { once: true })
  const channel = peer.createDataChannel('events', { ordered: true })
  channel.onmessage = (e) => receive(JSON.parse(e.data))
  channel.onclose = lost
  peer.onconnectionstatechange = () => {
    if (['failed', 'disconnected'].includes(peer.connectionState)) lost()
  }

  await peer.setLocalDescription(await peer.createOffer())
  if (peer.iceGatheringState !== 'complete') {
    await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('Закрыто')), {
        once: true,
      })

      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === 'complete') resolve()
      }
    })
  }

  const response = await fetch('/live/connect' + query, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(peer.localDescription),
  })

  if (!response.ok) throw new Error('Не удалось установить соединение')

  await peer.setRemoteDescription(await response.json())
}
