#!/usr/bin/env python3
"""Decrypt eloshapes.com encrypted .glb 3D model files.

The .glb files from https://assets.eloshapes.com/3d-models/mice/ use AES-256-GCM.
Format: bytes 0-11 = 12-byte IV, bytes 12-27 = 16-byte auth tag, bytes 28+ = ciphertext.

Usage:
  python decrypt_glb.py <encrypted.glb> [output.glb]
  python decrypt_glb.py https://assets.eloshapes.com/3d-models/mice/wlmouse-beast-x-pro
"""

import sys
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# Static AES-256 key extracted from the WebAssembly module in the site's JS
# (base64: nJNQD4sQpStx7Q318sB4YjqZYI3Ve/Y4yKF5+4TMv9o=)
AES_KEY = bytes.fromhex(
    "9c93500f8b10a52b71ed0df5f2c078623a99608dd57bf638c8a179fb84ccbfda"
)


def decrypt_glb(data: bytes) -> bytes:
    """Decrypt an encrypted GLB buffer. Returns the raw GLB bytes."""
    iv = data[:12]
    auth_tag = data[12:28]
    ciphertext = data[28:]

    aesgcm = AESGCM(AES_KEY)
    return aesgcm.decrypt(iv, ciphertext + auth_tag, None)


def main():
    if len(sys.argv) < 2:
        print("Usage: python decrypt_glb.py <encrypted.glb> [output.glb]")
        sys.exit(1)

    input_path = sys.argv[1]
    output_path = sys.argv[2] if len(sys.argv) > 2 else input_path.rsplit(".", 1)[0] + "-decrypted.glb"

    if input_path.startswith("http://") or input_path.startswith("https://"):
        import urllib.request
        print(f"Fetching: {input_path}")
        data = urllib.request.urlopen(input_path).read()
    else:
        with open(input_path, "rb") as f:
            data = f.read()

    decrypted = decrypt_glb(data)
    with open(output_path, "wb") as f:
        f.write(decrypted)
    print(f"Decrypted: {output_path} ({len(decrypted)} bytes)")


if __name__ == "__main__":
    main()
