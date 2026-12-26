#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
mkdir -p private
if [[ ! -x private/media || native/Media.swift -nt private/media ]]; then
  echo 'Готовим обработчик фотографий и QR-кодов…'
  xcrun swiftc -O native/Media.swift -o private/media-$$
  mv private/media-$$ private/media
fi
exec /usr/bin/python3 -u server.py "$@"
