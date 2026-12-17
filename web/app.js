'use strict';
const $ = (id) => document.getElementById(id);
const [room, secret] = location.hash.slice(1).split('.');
let stream, ws, pc, ice = [], wanted = false, camOn = true, micOn = true, audioCtx, statsTimer, queue = Promise.resolve();
const status = (t) => { $('status').textContent = t; };
if (!room || !secret) { status('Link de convite inválido.'); $('start').disabled = true; }

async function capture() {
  try {
    const cam = $('cam').value, mic = $('mic').value;
    stream?.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({
      video: { ...(cam && { deviceId: { exact: cam } }), width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { ...(mic && { deviceId: { exact: mic } }), echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    $('preview').srcObject = stream;
    apply();
    for (const s of pc?.getSenders() ?? []) if (s.track) await s.replaceTrack(stream.getTracks().find((t) => t.kind === s.track.kind));
    const a = stream.getAudioTracks()[0].getSettings();
    $('aec').textContent = a.echoCancellation ? 'Cancelamento de eco ativo.' : 'Este navegador não confirmou o cancelamento de eco. Use fones.';
    await devices(); meter();
    for (const id of ['camBtn', 'micBtn', 'join']) $(id).disabled = false;
  } catch (e) { status('Não foi possível abrir câmera/microfone: ' + e.name); }
}
async function devices() {
  const list = await navigator.mediaDevices.enumerateDevices();
  const used = stream.getTracks().map((t) => t.getSettings().deviceId);
  for (const [id, kind] of [['cam', 'videoinput'], ['mic', 'audioinput'], ['out', 'audiooutput']]) {
    const prev = $(id).value, items = list.filter((d) => d.kind === kind);
    $(id).replaceChildren(...items.map((d) => new Option(d.label || kind, d.deviceId, false, id === 'out' ? d.deviceId === prev : used.includes(d.deviceId))));
    if (id === 'out') $(id).hidden = !items.length || !$('remote').setSinkId;
  }
}
function meter() {
  audioCtx?.close();
  audioCtx = new AudioContext();
  const an = audioCtx.createAnalyser(), buf = new Float32Array(an.fftSize);
  audioCtx.createMediaStreamSource(stream).connect(an);
  const ctx = audioCtx;
  (function tick() {
    if (ctx !== audioCtx) return;
    an.getFloatTimeDomainData(buf);
    $('level').value = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
    requestAnimationFrame(tick);
  })();
}
function apply() {
  stream.getVideoTracks()[0].enabled = camOn; stream.getAudioTracks()[0].enabled = micOn;
  $('camBtn').textContent = camOn ? 'Desligar câmera' : 'Ligar câmera';
  $('micBtn').textContent = micOn ? 'Desligar microfone' : 'Ligar microfone';
}
const signal = (data) => ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'signal', data }));
function closePeer() { clearInterval(statsTimer); pc?.close(); pc = null; }
function newPeer() {
  closePeer();
  const p = pc = new RTCPeerConnection({ iceServers: ice });
  p.onicecandidate = (e) => e.candidate && signal({ candidate: e.candidate });
  p.ontrack = (e) => { if (e.track.kind === 'audio') { $('remote').srcObject = new MediaStream([e.track]); $('remote').play().catch(() => status('Toque na tela para ouvir o estúdio.')); } };
  p.onconnectionstatechange = () => status({ connecting: 'Conectando…', connected: 'Conectado', disconnected: 'Conexão instável', failed: 'Sem conexão de mídia. Aguardando o estúdio…' }[p.connectionState] ?? '');
  statsTimer = setInterval(async () => {
    if (p.connectionState !== 'connected') return;
    for (const r of (await p.getStats()).values())
      if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime !== undefined) status(`Conectado · atraso de rede ${Math.round(r.currentRoundTripTime * 1000)} ms`);
  }, 3000);
}
// O estúdio faz a oferta; o convidado responde.
async function onSignal(d) {
  if (d.sdp?.type === 'offer') {
    if (d.fresh || !pc) newPeer();
    await pc.setRemoteDescription(d.sdp);
    for (const t of pc.getTransceivers()) {
      const track = stream.getTracks().find((x) => x.kind === t.receiver.track.kind);
      if (track && !t.sender.track) { await t.sender.replaceTrack(track); t.direction = 'sendrecv'; t.sender.setStreams?.(stream); }
    }
    await pc.setLocalDescription();
    signal({ sdp: pc.localDescription });
  } else if (d.candidate && pc) await pc.addIceCandidate(d.candidate);
}
function connect() {
  status('Conectando…');
  ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws');
  ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room, secret, password: $('pw').value, name: $('name').value || undefined }));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'joined') { ice = m.iceServers ?? []; status('Aguardando o estúdio…'); }
    if (m.type === 'signal') queue = queue.then(() => onSignal(m.data)).catch(() => status('Falha na negociação.'));
  };
  ws.onclose = (e) => {
    closePeer();
    if (!wanted) return;
    if (e.code >= 4000) { stop(); status('Saiu da sala: ' + e.reason); }
    else { status('Reconectando…'); setTimeout(() => wanted && connect(), 2000); }
  };
}
function stop() { wanted = false; ws?.close(); closePeer(); $('join').hidden = false; $('leave').hidden = true; }
$('start').onclick = capture;
$('cam').onchange = $('mic').onchange = capture;
$('out').onchange = () => $('remote').setSinkId($('out').value).catch(() => status('Não foi possível trocar a saída.'));
$('camBtn').onclick = () => { camOn = !camOn; apply(); };
$('micBtn').onclick = () => { micOn = !micOn; apply(); };
$('join').onclick = () => { wanted = true; $('join').hidden = true; $('leave').hidden = false; navigator.wakeLock?.request('screen').catch(() => {}); connect(); };
$('leave').onclick = () => { stop(); status('Você saiu.'); };
document.addEventListener('click', () => $('remote').srcObject && $('remote').play().catch(() => {}));
