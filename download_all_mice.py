#!/usr/bin/env python3
"""
Download and decrypt ALL eloshapes.com 3D mouse models (153 unique files).
No overwrites - unique filenames using brand + model + variant/handle.

Usage: python download_all_mice.py [output_dir]
"""

import os, sys, json, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

SUPABASE_URL = "https://qyjffrmfirkwcwempawu.supabase.co"
ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF5amZmcm1maXJrd2N3ZW1wYXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MjY3NzAyNzgsImV4cCI6MjA0MjM0NjI3OH0.clLm3KrW9nuWtWRgL4VXz2dH0zohot2Q3XqQ1lSRelI"
AES_KEY = bytes.fromhex("9c93500f8b10a52b71ed0df5f2c078623a99608dd57bf638c8a179fb84ccbfda")
CDN_BASE = "https://assets.eloshapes.com/3d-models/mice/"
OUTDIR = sys.argv[1] if len(sys.argv) > 1 else "mice_3d_models"

def fetch_all_mice():
    all_data = []
    seen = set()
    offset = 0
    limit = 1000

    while True:
        url = f"{SUPABASE_URL}/rest/v1/products_available_v12_b7d2c?select=mouse__3d_model_path_handle,general__brand_names,general__model,general__variant,general__handle&general__category=eq.mouse&mouse__3d_model_path_handle=not.is.null&limit={limit}&offset={offset}"
        req = urllib.request.Request(url)
        req.add_header("apikey", ANON_KEY)
        req.add_header("Authorization", f"Bearer {ANON_KEY}")

        resp = urllib.request.urlopen(req, timeout=30)
        batch = json.loads(resp.read())
        if not batch:
            break

        for item in batch:
            path = item.get("mouse__3d_model_path_handle")
            if path and path not in seen:
                seen.add(path)
                all_data.append(item)

        offset += limit
        if len(batch) < limit:
            break

    return all_data

def make_filename(item):
    brand = (item.get("general__brand_names") or [""])[0]
    model = item.get("general__model", "")
    variant = item.get("general__variant", "")
    handle = item.get("general__handle", "")
    path = item.get("mouse__3d_model_path_handle", "")

    base = f"{brand} {model} {variant}".strip()
    if not base.replace(" ", ""):
        base = handle or path.rsplit(".", 1)[0]
    base = base.replace("/", "_").replace(" ", "_").replace(":", "").replace("'", "")

    if len(base) > 120:
        base = base[:120]

    return f"{base}.glb"

def download_one(url, outpath):
    if os.path.exists(outpath):
        return "skipped", outpath, 0

    try:
        req = urllib.request.Request(url)
        req.add_header("Referer", "https://www.eloshapes.com/")
        req.add_header("User-Agent", "Mozilla/5.0")
        resp = urllib.request.urlopen(req, timeout=60)
        data = resp.read()

        iv = data[:12]
        auth_tag = data[12:28]
        ciphertext = data[28:]

        aesgcm = AESGCM(AES_KEY)
        decrypted = aesgcm.decrypt(iv, ciphertext + auth_tag, None)

        with open(outpath, "wb") as f:
            f.write(decrypted)
        return "ok", outpath, len(decrypted)
    except Exception as e:
        return "failed", outpath, str(e)

def main():
    os.makedirs(OUTDIR, exist_ok=True)

    print("Fetching mice list from Supabase...")
    mice = fetch_all_mice()

    name_count = {}
    tasks = []
    for item in mice:
        path = item["mouse__3d_model_path_handle"]
        fname = make_filename(item)

        if fname in name_count:
            name_count[fname] += 1
            base, ext = fname.rsplit(".", 1)
            fname = f"{base}_{name_count[fname]}.{ext}"
        else:
            name_count[fname] = 1

        url = CDN_BASE + path
        outpath = os.path.join(OUTDIR, fname)
        tasks.append((url, outpath))

    print(f"Total unique 3D models: {len(tasks)}")
    print(f"Downloading to: {OUTDIR}/\n")

    ok = skipped = failed = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        futures = {ex.submit(download_one, url, out): (url, out) for url, out in tasks}
        for i, f in enumerate(as_completed(futures), 1):
            status, out, detail = f.result()
            if status == "ok":
                ok += 1
                print(f"[{i}/{len(tasks)}] OK  {os.path.basename(out)} ({detail//1024}KB)")
            elif status == "skipped":
                skipped += 1
                print(f"[{i}/{len(tasks)}] SKIP {os.path.basename(out)} (exists)")
            else:
                failed += 1
                print(f"[{i}/{len(tasks)}] FAIL {os.path.basename(out)}: {detail}")

    print(f"\nDone: {ok} downloaded, {skipped} skipped, {failed} failed")

if __name__ == "__main__":
    main()
