"""Generate VAPID keys for Web Push.

Run from the repository root:

    backend\\.venv\\Scripts\\python.exe backend\\scripts\\generate-vapid-keys.py

Paste the two printed lines into backend/.env, then restart the API.
"""

from __future__ import annotations

import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def main() -> None:
    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    public_point = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )
    public_b64 = base64.urlsafe_b64encode(public_point).rstrip(b"=").decode("ascii")
    private_b64 = base64.b64encode(private_pem).decode("ascii")

    print(f"VAPID_PUBLIC_KEY={public_b64}")
    print(f"VAPID_PRIVATE_KEY_B64={private_b64}")


if __name__ == "__main__":
    main()
