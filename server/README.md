# Sinalização
    npm ci && npm test
    ADMIN_TOKEN=$(openssl rand -hex 32) npm start
Escuta só em 127.0.0.1; em produção use um proxy HTTPS/WSS (atrás dele, TRUST_PROXY=1).
API (Bearer ADMIN_TOKEN): POST /rooms {name,max}; POST /rooms/:id/links {ttlSeconds?,password?};
PATCH /rooms/:id {enabled}; DELETE /links/:id.
A expiração bloqueia novas entradas; para derrubar uma sessão ativa, revogue o link.

Página do convidado: https://SEU-DOMINIO/#IDSALA.SEGREDO (id da sala e secret devolvidos pela API).
STUN/TURN: variável ICE_SERVERS (JSON no formato RTCIceServer).
O estúdio envia {type:"signal",to,data:{sdp,fresh}}; o convidado responde.
