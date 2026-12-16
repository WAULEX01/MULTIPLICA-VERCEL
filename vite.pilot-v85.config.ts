import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({
 root:resolve(process.cwd(),'pilot-v85'),
 envDir:process.cwd(),
 envPrefix:'VITE_MP85_PILOT_',
 publicDir:false,
 plugins:[react()],
 build:{outDir:resolve(process.cwd(),'dist-v85-pilot'),emptyOutDir:true,sourcemap:false},
});
