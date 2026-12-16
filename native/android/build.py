"""No Gradle or network required. Pass the release keystore using environment variables."""
import subprocess as sp, os, shutil, tempfile, zipfile, sys
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
sdk=Path(os.environ.get('ANDROID_HOME','')).resolve()
bt=Path(os.environ.get('ANDROID_BUILD_TOOLS',sdk/'build-tools/36.0.0')).resolve()
jar=Path(os.environ.get('ANDROID_JAR',sdk/'platforms/android-36/android.jar')).resolve()
key=Path(os.environ['PENLAB_KEYSTORE']).resolve()
if not key.is_file() or not os.environ.get('PENLAB_STOREPASS'):sys.exit('A private signing key and password are required.')
output=root/'downloads/PenLab-Android.apk'
output.parent.mkdir(exist_ok=True)
def run(*args):sp.run([str(a) for a in args],check=True,cwd=here)
with tempfile.TemporaryDirectory() as temp:
    wd=Path(temp)
    classes=wd/'classes'
    classes.mkdir()
    run(bt/'aapt2','compile','--dir',here/'res','-o',wd/'res.zip')
    run(bt/'aapt2','link','-I',jar,'--manifest',here/'AndroidManifest.xml','-A',root/'docs','-0','mp4','-o',wd/'app.apk',wd/'res.zip')
    cc=['java',os.environ['JAVA_SOURCE_LAUNCHER']] if 'JAVA_SOURCE_LAUNCHER' in os.environ else ['javac']
    run(*cc,'-encoding','UTF-8','-source','8','-target','8','-bootclasspath',str(bt/'core-lambda-stubs.jar')+os.pathsep+str(jar),'-d',classes,here/'java/MainActivity.java')
    run(bt/'d8','--min-api','26','--lib',jar,'--release','--output',wd,*sorted(classes.rglob('*.class')))
    with zipfile.ZipFile(wd/'app.apk','a') as f:f.write(wd/'classes.dex','classes.dex')
    run(bt/'zipalign','-f','4',wd/'app.apk',wd/'aligned.apk')
    run(bt/'apksigner','sign','--ks',key,'--ks-key-alias','penlab','--ks-pass','env:PENLAB_STOREPASS','--v4-signing-enabled','false','--out',output,wd/'aligned.apk')
    run(bt/'apksigner','verify','--verbose','--print-certs',output)
    run(bt/'zipalign','-c','4',output)
