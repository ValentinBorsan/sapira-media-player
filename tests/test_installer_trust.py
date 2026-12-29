import base64, hashlib, json, os, subprocess, sys, tempfile, unittest
from pathlib import Path
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from unittest.mock import patch, Mock
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'packaging/linux-installer'))
import sapira_trust as t
class TrustTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.p=Path(self.tmp.name)
  key=Ed25519PrivateKey.generate();priv=self.p/'private.pem';priv.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()));priv.chmod(0o600)
  self.pub=self.p/'public.pem';self.pub.write_bytes(key.public_key().public_bytes(serialization.Encoding.PEM,serialization.PublicFormat.SubjectPublicKeyInfo));self.fpr=t.sha(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo))
  self.bundle=self.p/'Sapira-Media-Player-0.2.3-x86_64.flatpak';self.bundle.write_bytes(b'test artifact not a real flatpak');self.sums=self.p/'SHA256SUMS.txt';self.sums.write_text(t.sha(self.bundle.read_bytes())+'  '+self.bundle.name+'\n');self.gpg=self.p/'sapira-public.gpg';self.gpg.write_bytes(b'test key bytes');self.man=self.p/'signed.json'
  self.cmd=['node',str(ROOT/'scripts/sapira-flatpak-sign.mjs'),str(self.bundle),str(self.sums),'3',str(self.man),str(self.gpg)];self.env={**os.environ,'SAPIRA_SIGNING_DIR':str(self.p)};subprocess.run(self.cmd,env=self.env,check=True,capture_output=True)
 def load(self):return t.load_manifest(self.man,self.pub,self.fpr,3)
 def test_valid(self):
  m=self.load();self.assertEqual(m['revision'],3);self.assertEqual(m['repository']['keySha256'],t.sha(self.gpg.read_bytes()));target=self.p/'copy';t.verified_copy(self.bundle,target,m['bundle']);self.assertEqual(target.read_bytes(),self.bundle.read_bytes())
 def test_wrong_fingerprint_and_revision(self):
  for f,r in [('0'*64,1),(self.fpr,4)]:
   with self.assertRaises(t.TrustError):t.load_manifest(self.man,self.pub,f,r)
 def test_tampered_signature(self):
  e=json.loads(self.man.read_text());e['payload']=base64.b64encode(b'{}').decode();self.man.write_text(json.dumps(e))
  with self.assertRaises(t.TrustError):self.load()
 def test_bad_bundle(self):
  m=self.load();self.bundle.write_bytes(b'changed')
  with self.assertRaises(t.TrustError):t.verified_copy(self.bundle,self.p/'copy',m['bundle'])
  cmd=self.cmd.copy();cmd[5]=str(self.p/'new.json');self.assertNotEqual(subprocess.run(cmd,env=self.env,capture_output=True).returncode,0)
 def test_no_overwrite(self):self.assertNotEqual(subprocess.run(self.cmd,env=self.env,capture_output=True).returncode,0)
 def test_repository_key_mismatch_no_install(self):
  m=self.load();response=Mock();response.geturl.return_value=t.KEY_URL;response.read.return_value=b'wrong';ctx=Mock();ctx.__enter__=Mock(return_value=response);ctx.__exit__=Mock(return_value=False)
  with patch.object(t.os,'geteuid',return_value=1000),patch.object(t.shutil,'which',return_value='/usr/bin/flatpak'),patch.object(t,'output',side_effect=['x86_64','']),patch.object(t.subprocess,'run',return_value=Mock(returncode=1)),patch.object(t.urllib.request,'urlopen',return_value=ctx),patch.object(t,'run') as run:
   with self.assertRaises(t.TrustError):t.install(m,'repo','',lambda _:None)
   run.assert_not_called()
 def test_wrong_arch_no_install(self):
  with patch.object(t.os,'geteuid',return_value=1000),patch.object(t.shutil,'which',return_value='/usr/bin/flatpak'),patch.object(t,'output',return_value='aarch64'),patch.object(t,'run') as run:
   with self.assertRaises(t.TrustError):t.install(self.load(),'local',str(self.bundle),lambda _:None)
   run.assert_not_called()
if __name__=='__main__':unittest.main()
