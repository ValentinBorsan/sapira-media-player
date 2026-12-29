import importlib.util, pathlib, tempfile, hashlib, unittest
from unittest.mock import patch
p=pathlib.Path(__file__).resolve().parents[1]/'packaging/linux-installer/sapira-setup.py'
spec=importlib.util.spec_from_file_location('setup',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Test(unittest.TestCase):
 def test_valid(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'Sapira-Media-Player-0.2.3-x86_64.flatpak';p.write_bytes(b'fixture'); h=hashlib.sha256(b'fixture').hexdigest();self.assertEqual(m.check_input(str(p),h,'x86_64'),p); m.verified_copy(p,pathlib.Path(d)/'copy',h);self.assertEqual((pathlib.Path(d)/'copy').read_bytes(),b'fixture')
   with self.assertRaises(ValueError):m.check_input(str(p),h,'aarch64')
   with self.assertRaises(ValueError):m.check_input(str(p),'123','x86_64')
 def test_no_install_on_bad_hash(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'Sapira-Media-Player-0.2.3-x86_64.flatpak';p.write_bytes(b'fixture')
   with patch.object(m.platform,'system',return_value='Linux'),patch.object(m.shutil,'which',return_value='/usr/bin/flatpak'),patch.object(m.subprocess,'check_output',return_value='x86_64\n'),patch.object(m.subprocess,'Popen') as pop:
    with self.assertRaisesRegex(ValueError,'mismatch'):m.install_bundle(str(p),'0'*64,lambda s:None)
    pop.assert_not_called()
 def test_success_mock(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'Sapira-Media-Player-0.2.3-aarch64.flatpak';p.write_bytes(b'fixture'); h=hashlib.sha256(b'fixture').hexdigest()
   with patch.object(m.platform,'system',return_value='Linux'),patch.object(m.shutil,'which',return_value='/usr/bin/flatpak'),patch.object(m.subprocess,'check_output',side_effect=['aarch64\n','app/com.sapiraplayer.Sapira/aarch64/stable\n']),patch.object(m.subprocess,'Popen') as pop:
    pop.return_value.stdout=['done\n'];pop.return_value.wait.return_value=0;m.install_bundle(str(p),h,lambda s:None);args=pop.call_args.args[0];self.assertEqual(args[:6],['/usr/bin/flatpak','install','--user','--bundle','--noninteractive','--assumeyes']);self.assertFalse(pathlib.Path(args[-1]).exists())
if __name__=='__main__':unittest.main()
