# MGA Remote Call 0.1.0 (inicial)
O plugin registra a fonte no OBS e salva o tamanho da área.
O servidor de salas e links está em `server/`.
Ainda não há WebRTC, página do convidado, áudio nem instalador.

## Compilar (Windows)
Envie ao GitHub. O workflow `windows` (ainda não executado) usa o modelo oficial de plugins
do OBS e publica um artefato. A versão do libobs é a definida pelo modelo.

## Instalar para teste (OBS 33+, ainda não testado)
DLL em `C:\ProgramData\obs-studio\plugins\mga-remote-call\`;
pasta `locale` em `...\mga-remote-call\data\`.

## Teste local (Linux, libobs-dev)
    gcc -shared -fPIC -Wall -Werror -I/usr/include/obs src/plugin-main.c -lobs -o mga-remote-call.so
    gcc -I/usr/include/obs tests/load_test.c -lobs -o load_test && ./load_test

Licença: GPL-2.0-or-later.
