# eloshapes 3D mouse model tools

Download and decrypt 3D mouse models from [eloshapes.com](https://www.eloshapes.com/).

## Install

```bash
pip install -r requirements.txt
```

## Usage

### Download all models

```bash
python download_all_mice.py [output_dir]
```

### Decrypt a single model

```bash
python decrypt_glb.py <encrypted.glb> [output.glb]
python decrypt_glb.py https://assets.eloshapes.com/3d-models/mice/wlmouse-beast-x-pro
```

### JS alternative

```bash
node decrypt_glb.js <encrypted.glb> [output.glb]
```

## How it works

Model files use AES-256-GCM encryption. Format: 12-byte IV, 16-byte auth tag, then ciphertext.
