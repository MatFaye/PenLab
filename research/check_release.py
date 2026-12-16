"""Compare every deployed app asset to both packaged copies. No build tools required."""
from pathlib import Path
import zipfile, hashlib, json, sys
root=Path(__file__).resolve().parents[1]
artifacts=root/'downloads'
manifest=artifacts/'SHA256SUMS'
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check():
    lines=[]
    for filename,prefix,required in [
        ('PenLab-Android.apk','assets/',['AndroidManifest.xml','classes.dex','resources.arsc']),
        ('PenLab-Windows-x64.zip','PenLab/app/',['PenLab/PenLab.exe','PenLab/WebView2Loader.dll',
         'PenLab/Microsoft.Web.WebView2.WinForms.dll','PenLab/Microsoft.Web.WebView2.Core.dll','PenLab/WebView2-notices/LICENSE.txt'])]:
        file=artifacts/filename
        with zipfile.ZipFile(file) as z:
            assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
            assert all(r in z.namelist() for r in required)
            assert not any(n.lower().endswith(('.jks','.p12','.pem','.key','.keystore')) for n in z.namelist())
            files=[x for x in (root/'docs').rglob('*') if x.is_file() and x.name!='.nojekyll']
            expected={prefix+x.relative_to(root/'docs').as_posix() for x in files}
            assert {s for s in z.namelist() if s.startswith(prefix) and not s.endswith('/') and not s.endswith('.nojekyll')}==expected
            for x in files:
                assert z.read(prefix+x.relative_to(root/'docs').as_posix())==x.read_bytes(),str(x)
            print(filename,len(files),'matching assets')
            lines.append(digest(file)+'  '+filename)
    result='\n'.join(lines)+'\n'
    if '--write' in sys.argv:manifest.write_text(result)
    else:assert manifest.read_text()==result, 'Release checksum mismatch'
    print(result,end='')
if __name__=='__main__':check()
