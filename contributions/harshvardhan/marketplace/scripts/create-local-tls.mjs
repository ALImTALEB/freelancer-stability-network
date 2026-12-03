// Generate short-lived certificates for isolated local tests only. Uses OpenSSL,
// preserving existing certificates and keeping keys outside Git/build contexts.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,access,chmod,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
const directory=resolve('.local/certs');
await mkdir(directory,{recursive:true,mode:0o700});
for(const file of ['server.crt','server.key','ca.crt','ca.key']) {
 try { await access(resolve(directory,file));throw new Error('Existing TLS files are preserved. Use another isolated project copy to generate test certificates.'); }
 catch(error){if(error.code!=='ENOENT')throw error;}
}
const candidates=[process.env.OPENSSL_BIN,'openssl',...(process.platform==='win32'?['C:\\Program Files\\Git\\usr\\bin\\openssl.exe']:[])].filter(Boolean);
const executable=candidates.find(bin=>spawnSync(bin,['version'],{stdio:'ignore'}).status===0);
const docker=executable?null:'docker';
if(docker&&spawnSync(docker,['image','inspect','freelancer-stability-network-tls-tools'],{stdio:'ignore'}).status!==0)throw new Error('OpenSSL is unavailable. Build the helper first: docker build --target tls-tools -t freelancer-stability-network-tls-tools .');
const file=name=>executable?resolve(directory,name):'/certs/'+name;
for(const name of ['ca.key.tmp','server.key.tmp'])await writeFile(resolve(directory,name),'',{mode:0o600});
await writeFile(resolve(directory,'server.ext'),['basicConstraints=critical,CA:FALSE','keyUsage=critical,digitalSignature,keyEncipherment','extendedKeyUsage=serverAuth','subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1'].join('\n'),{mode:0o600});
function openssl(args){
 const dockerArgs=['run','--rm','--read-only','--tmpfs','/tmp','--cap-drop','ALL','--security-opt','no-new-privileges','--user',`${process.getuid?.()??1000}:${process.getgid?.()??1000}`,'-v',`${directory}:/certs:rw`,'freelancer-stability-network-tls-tools',...args];
 const result=spawnSync(executable||docker,executable?args:dockerArgs,{encoding:'utf8'});
 if(result.status!==0)throw new Error('OpenSSL certificate generation failed. Check OpenSSL/Docker availability and certificate-folder permissions.');
}
openssl(['req','-x509','-newkey','rsa:3072','-sha256','-nodes','-days','7','-subj','/CN=FSN Local Test CA','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout',file('ca.key.tmp'),'-out',file('ca.crt')]);
openssl(['req','-new','-newkey','rsa:3072','-sha256','-nodes','-subj','/CN=localhost','-keyout',file('server.key.tmp'),'-out',file('server.csr')]);
openssl(['x509','-req','-in',file('server.csr'),'-CA',file('ca.crt'),'-CAkey',file('ca.key.tmp'),'-set_serial','0x'+randomBytes(16).toString('hex'),'-days','7','-sha256','-extfile',file('server.ext'),'-out',file('server.crt')]);
for(const name of ['ca','server']){await rename(resolve(directory,name+'.key.tmp'),resolve(directory,name+'.key'));await chmod(resolve(directory,name+'.key'),0o600);}
console.log('Local test certificates created in .local/certs (7 days). Keys were not printed and are excluded from Git/Docker contexts. Public hosting requires a trusted certificate for your domain.');
