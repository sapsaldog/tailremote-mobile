/*
 * The WebRTC side of a made-up host. Runs in a page of its own, beside the page with the viewer.
 * The picture is a moving test image with a grid every 100 points, so that a screenshot shows
 * which point of the "computer's screen" is where. Everything the viewer sends is recorded.
 */
window.fakeHost = (() => {
  let pc = null;
  let input = null;
  let messages = []; // [ms, name of the channel, bytes as hex or the text]
  let canvas = null;
  let back = null;

  /** Shows a screen of this size in points. The video is smaller, which costs less. */
  function show(width, height) {
    const scale = 1 / Math.ceil(width / 1000);
    back = new OffscreenCanvas(Math.round(width * scale / 2) * 2, Math.round(height * scale / 2) * 2);
    canvas = new OffscreenCanvas(back.width, back.height);
    const c = back.getContext('2d', { alpha: false });
    c.scale(canvas.width / width, canvas.height / height);
    c.fillStyle = '#24405c';
    c.fillRect(0, 0, width, height);
    c.strokeStyle = '#5b86ad';
    c.fillStyle = '#cfe3f5';
    c.font = '20px sans-serif';
    c.lineWidth = 2;
    for (let x = 0; x < width; x += 100) { c.strokeRect(x, -9, 0, height + 18); c.fillText(x, x + 5, 20); }
    for (let y = 100; y < height; y += 100) { c.strokeRect(-9, y, width + 18, 0); c.fillText(y, 5, y + 20); }
    c.strokeStyle = '#ffd166';
    c.lineWidth = 6;
    c.strokeRect(3, 3, width - 6, height - 6);
  }

  const track = new MediaStreamTrackGenerator({ kind: 'video' });
  const writer = track.writable.getWriter();
  let frame = 0;
  setInterval(() => {
    if (!canvas) return;
    const picture = canvas.getContext('2d', { alpha: false });
    picture.drawImage(back, 0, 0);
    picture.fillStyle = '#ffd166';
    picture.fillRect((frame++ * 8) % canvas.width, canvas.height / 2 - 6, 40, 12);
    writer.write(new VideoFrame(canvas, { timestamp: performance.now() * 1000 }));
  }, 50);

  const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

  /** Takes the offer of a viewer and returns the answer; a connection from before ends. */
  async function connect(sdp) {
    if (pc) pc.close();
    const mine = pc = new RTCPeerConnection();
    input = null;
    mine.ondatachannel = ({ channel }) => {
      channel.binaryType = 'arraybuffer';
      if (channel.label === 'input') input = channel;
      channel.onmessage = ({ data }) => {
        messages.push([performance.now(), channel.label, typeof data === 'string' ? data : hex(data), typeof data]);
      };
    };
    // the quality does not have to climb from a very low start
    const fast = sdp.replace(/^(a=fmtp:\d+ .*(?:packetization-mode|profile-id|level-idx).*)$/gm, '$1;x-google-start-bitrate=6000');
    await mine.setRemoteDescription({ type: 'offer', sdp: fast });
    mine.addTrack(track, new MediaStream([track]));
    await mine.setLocalDescription(await mine.createAnswer());
    await new Promise((resolve) => {
      const check = () => { if (mine.iceGatheringState === 'complete') resolve(); };
      mine.onicegatheringstatechange = check;
      check();
    });
    // only 127.0.0.1, so that nothing leaves this computer
    return mine.localDescription.sdp.split('\r\n').filter((line) => !line.startsWith('a=candidate:') || line.includes(' 127.0.0.1 ')).join('\r\n');
  }

  function drop() {
    if (pc) pc.close();
    pc = input = null;
  }

  /** To the viewer: a text, or an array of bytes. */
  function send(message) {
    input.send(typeof message === 'string' ? message : new Uint8Array(message));
  }

  /** Everything received since the last call. */
  function take() {
    const all = messages;
    messages = [];
    return all;
  }

  return { show, connect, drop, send, take, state: () => (pc ? pc.connectionState : 'none') };
})();
