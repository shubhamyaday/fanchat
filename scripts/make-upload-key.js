// Makes the upload key that signs Fanchat for Google Play. Needs only Node.
// Nothing leaves this computer: the files go to android/secret, which git ignores.
import forge from 'node-forge';
import { randomBytes, X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? 'android/secret');
if (existsSync(join(dir, 'upload-key.p12'))) {
  console.error(`There is already a key in ${dir}. Google Play only accepts updates signed with the same key, so it was left alone.`);
  process.exit(1);
}
const password = randomBytes(18).toString('base64url');
const keys = forge.pki.rsa.generateKeyPair({ bits: 4096 });
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey;
cert.serialNumber = `00${randomBytes(12).toString('hex')}`;
cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date(Date.now() + 30 * 365.25 * 864e5);
const name = [{ name: 'commonName', value: 'Fanchat upload key' }];
cert.setSubject(name); cert.setIssuer(name);
cert.sign(keys.privateKey, forge.md.sha256.create());

const p12 = Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { friendlyName: 'upload', algorithm: 'aes256' })).getBytes(), 'binary');
const print = new X509Certificate(forge.pki.certificateToPem(cert)).fingerprint256;
mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(join(dir, 'upload-key.p12'), p12, { mode: 0o600 });
writeFileSync(join(dir, 'UPLOAD_KEY_BASE64.txt'), p12.toString('base64'), { mode: 0o600 });
writeFileSync(join(dir, 'UPLOAD_KEY_PASSWORD.txt'), password, { mode: 0o600 });
writeFileSync(join(dir, 'fingerprint.txt'), print);
console.log(`Your upload key is in ${dir}

Next: on GitHub, open Settings > Secrets and variables > Actions, and add two secrets.
  UPLOAD_KEY_BASE64    paste everything in UPLOAD_KEY_BASE64.txt
  UPLOAD_KEY_PASSWORD  paste everything in UPLOAD_KEY_PASSWORD.txt

Then copy the whole folder somewhere safe, such as a password manager. Don't share it or post it anywhere.`);
