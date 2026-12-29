// One WebRTC connection. The fan always offers; the host answers.
// Every fresh offer carries a new generation number, so either side can reload mid-call and reconnect.
export function connectPeer({ ice, offers, local, onRemote, send }: { ice: RTCIceServer[]; offers: boolean; local: MediaStream; onRemote: (s: MediaStream) => void; send: (d: any) => void }) {
  let pc: RTCPeerConnection | null = null, gen = 0, closed = false;
  let queue: Promise<any> = Promise.resolve();

  function build(g: number) {
    pc?.close();
    gen = g;
    const p = (pc = new RTCPeerConnection({ iceServers: ice }));
    local.getTracks().forEach((t) => p.addTrack(t, local));
    p.ontrack = (e) => onRemote(e.streams[0]);
    p.onicecandidate = (e) => e.candidate && send({ g, ice: e.candidate });
    p.onconnectionstatechange = () => { if (offers && p === pc && p.connectionState === 'failed') offer(); };
    return p;
  }
  const offer = () => { queue = queue.then(async () => {
    if (closed) return;
    const p = build(Date.now());
    await p.setLocalDescription(await p.createOffer());
    send({ g: gen, sdp: p.localDescription });
  }).catch(console.error); };

  if (offers) offer(); else send({ hello: true });

  return {
    receive(d: any) {
      if (d.hello) { if (offers) offer(); return; }
      queue = queue.then(async () => {
        if (closed) return;
        if (d.sdp?.type === 'offer') {
          if (d.g <= gen) return;
          const p = build(d.g);
          await p.setRemoteDescription(d.sdp);
          await p.setLocalDescription(await p.createAnswer());
          send({ g: gen, sdp: p.localDescription });
        } else if (d.g === gen && pc) {
          if (d.sdp) await pc.setRemoteDescription(d.sdp);
          else if (d.ice) await pc.addIceCandidate(d.ice);
        }
      }).catch(console.error);
    },
    close() { closed = true; pc?.close(); },
  };
}
