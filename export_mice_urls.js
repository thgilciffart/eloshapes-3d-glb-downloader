// PASTE THIS IN THE BROWSER CONSOLE on https://www.eloshapes.com/mouse/compare
// It will generate a shell script to download and decrypt ALL 3D mouse models.
// Then pipe the output to a file and run it.

(async () => {
  // Access Supabase client from the Nuxt app
  const nuxtApp = document.querySelector('#__nuxt')?.__vue_app__;
  if (!nuxtApp) { console.error('Nuxt app not found'); return; }
  
  // Find Supabase client - it's injected as $supabase or in the app context
  let supabase = nuxtApp.config.globalProperties.$supabase;
  if (!supabase) {
    // Try finding it in the Pinia stores or other global properties
    const keys = Object.keys(nuxtApp.config.globalProperties);
    for (const k of keys) {
      if (k.includes('supabase') || k.includes('api')) {
        supabase = nuxtApp.config.globalProperties[k];
        break;
      }
    }
  }
  
  if (!supabase) {
    console.error('Could not find Supabase client. Try inspecting nuxtApp.config.globalProperties');
    console.log('Available globals:', Object.keys(nuxtApp.config.globalProperties));
    return;
  }

  console.log('Fetching all mice with 3D models...');
  
  let allMice = [];
  let from = 0;
  const limit = 1000;
  
  while (true) {
    const { data, error } = await supabase
      .schema('api')
      .from('products_available_v12_b7d2c')
      .select('general__handle,general__brand_names,general__model,general__variant,mouse__3d_model_path_handle')
      .eq('general__category', 'mouse')
      .not('mouse__3d_model_path_handle', 'is', null)
      .range(from, from + limit - 1);
    
    if (error) { console.error(error); break; }
    if (!data || data.length === 0) break;
    
    allMice = allMice.concat(data);
    from += limit;
    console.log(`Fetched ${allMice.length} mice so far...`);
  }
  
  console.log(`Total: ${allMice.length} mice with 3D models`);

  // Generate download script
  let script = `#!/bin/bash
# Download and decrypt ALL eloshapes.com 3D mouse models
# Total: ${allMice.length} files
# Run: bash download_all_mice.sh

set -e
mkdir -p mice_3d_models
cd mice_3d_models

KEY_HEX='9c93500f8b10a52b71ed0df5f2c078623a99608dd57bf638c8a179fb84ccbfda'

decrypt() {
  python3 -c "
import sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
key = bytes.fromhex('\$KEY_HEX')
data = open(sys.argv[1], 'rb').read()
aesgcm = AESGCM(key)
dec = aesgcm.decrypt(data[:12], data[28:] + data[12:28], None)
open(sys.argv[2], 'wb').write(dec)
" "\$1" "\$2"
}

`;
  
  for (const mouse of allMice) {
    const path = mouse.mouse__3d_model_path_handle;
    const name = `${mouse.general__brand_names?.[0] || ''} ${mouse.general__model || ''}`.trim().replace(/[/\s]+/g, '_') || path;
    script += `echo "Downloading: ${name}..."
curl -sS -o '${path}.enc' \\
  -H 'Referer: https://www.eloshapes.com/' \\
  -H 'User-Agent: Mozilla/5.0' \\
  'https://assets.eloshapes.com/3d-models/mice/${path}.glb' && \\
decrypt '${path}.enc' '${name}.glb' && \\
rm '${path}.enc' &
`;
  }

  script += `\nwait\necho "Done! Downloaded and decrypted ${allMice.length} models."\n`;
  
  console.log('\n--- COPY THE SCRIPT BELOW ---\n');
  console.log(script);
  console.log('\n--- END SCRIPT ---');
  console.log(`\nSave this to download_all_mice.sh and run: bash download_all_mice.sh`);
})();
