"""Build and package the x64 desktop app from the same files as the website."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import subprocess,sys,os
here=Path(__file__).resolve().parent
root=here.parents[1]
os.chdir(here)
subprocess.check_call(['dotnet','build','PenLab.csproj','-c','Release','--nologo']+sys.argv[1:])
out=here/'bin/Release/net48'
dest=root/'downloads/PenLab-Windows-x64.zip'
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest,'w',compression=ZIP_DEFLATED,compresslevel=7) as z:
    for name in ['PenLab.exe','PenLab.exe.config','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','WebView2-notices/LICENSE.txt','WebView2-notices/NOTICE.txt']:
        z.write(out/name,'PenLab/'+name)
    for f in sorted((root/'docs').rglob('*')):
        if f.is_file() and f.name!='.nojekyll':z.write(f,'PenLab/app/'+f.relative_to(root/'docs').as_posix())
print(dest)
