// Prepare only static, allowlisted build assets. No legacy public tools, API routes,
 // source maps, SQL, backups, service workers, credentials or Vercel project linkage.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const out='beta85-static-package';
assert.ok(!fs.existsSync(out),'Use a clean output directory');
fs.mkdirSync(out);
for(const file of ['index.html','version.json','logo.png']){
  assert.ok(fs.statSync(path.join('dist',file)).isFile(),file);
  fs.copyFileSync(path.join('dist',file),path.join(out,file));
}
const copyStatic=(src,dst)=>{
  fs.mkdirSync(dst,{recursive:true});
  for(const entry of fs.readdirSync(src,{withFileTypes:true})){
    const a=path.join(src,entry.name), b=path.join(dst,entry.name);
    if(entry.isSymbolicLink())throw Error('Unexpected symbolic link');
    if(entry.isDirectory())copyStatic(a,b);
    else if(entry.isFile()&&/\.(js|css|png|jpe?g|webp|svg|woff2?|ttf|ico)$/i.test(entry.name)){
      if(/\.(js|css|svg)$/i.test(entry.name)){
        const code=fs.readFileSync(a,'utf8');
        assert.ok(!code.includes('qaaijdopbuhcfsuvtaew'),'Production endpoint detected: '+entry.name);
        assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(code),'Secret key marker detected: '+entry.name);
      }
      fs.copyFileSync(a,b);
    }
  }
};
copyStatic('dist/static',path.join(out,'static'));
const v=JSON.parse(fs.readFileSync(path.join(out,'version.json'),'utf8'));
assert.equal(v.appVersion,'v8.5.0');
assert.equal(v.dataGeneration,'beta85-lab-bbhqzjghgcvxftfhdvdy');
const html=fs.readFileSync(path.join(out,'index.html'),'utf8');
assert.ok(html.includes('bbhqzjghgcvxftfhdvdy.supabase.co'));
assert.ok(!html.includes('qaaijdopbuhcfsuvtaew'));
for(const m of html.matchAll(/(?:src|href)="(\/(?:static\/[^"]+|logo\.png)(?:\?[^"]*)?)"/g)){
  assert.ok(fs.existsSync(path.join(out,m[1].split('?')[0].slice(1))),'Missing asset '+m[1]);
}
fs.writeFileSync(path.join(out,'README.txt'),'Multiplica Plus 8.5 — pacote de homologação local.\nLaboratório fictício e consulta restrita da cópia real em /?consulta=real. Somente consulta. Inclui configuração estática própria; não contém funções de servidor nem service worker.\nPara abrir, sirva a pasta por HTTP em localhost (não abra index.html diretamente).\nOrigem externa permitida exclusivamente: https://project-87jnu.vercel.app.\nNão use o endereço oficial para este pacote.\n');
fs.writeFileSync(path.join(out,'vercel.json'),"{\n  \"framework\": null,\n  \"buildCommand\": null,\n  \"installCommand\": null,\n  \"outputDirectory\": \".\",\n  \"headers\": [\n    {\n      \"source\": \"/(.*)\",\n      \"headers\": [\n        {\n          \"key\": \"X-Robots-Tag\",\n          \"value\": \"noindex, nofollow, noarchive\"\n        },\n        {\n          \"key\": \"X-Content-Type-Options\",\n          \"value\": \"nosniff\"\n        },\n        {\n          \"key\": \"Referrer-Policy\",\n          \"value\": \"no-referrer\"\n        },\n        {\n          \"key\": \"X-Frame-Options\",\n          \"value\": \"DENY\"\n        },\n        {\n          \"key\": \"Content-Security-Policy\",\n          \"value\": \"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://bbhqzjghgcvxftfhdvdy.supabase.co; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\"\n        }\n      ]\n    },\n    {\n      \"source\": \"/version.json\",\n      \"headers\": [\n        {\n          \"key\": \"Cache-Control\",\n          \"value\": \"no-store\"\n        }\n      ]\n    },\n    {\n      \"source\": \"/\",\n      \"headers\": [\n        {\n          \"key\": \"Cache-Control\",\n          \"value\": \"no-store\"\n        }\n      ]\n    }\n  ]\n}\n");
console.log('Pacote estático isolado gerado. Sem deploy.');
