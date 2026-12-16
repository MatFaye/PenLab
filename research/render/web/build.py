"""Collect everything the offline reader needs into assets/. Run once on a machine with network access.
   pip install rapidocr==3.10.1 onnxruntime onnx ; npm pack onnxruntime-web@1.31.1 && tar xzf onnxruntime-web-1.31.1.tgz
   python build.py package        (package = the unpacked npm folder)"""
import shutil,sys
from pathlib import Path
import onnx,rapidocr
from onnxruntime.transformers.float16 import convert_float_to_float16
here=Path(__file__).resolve().parent;out=here/'assets';out.mkdir(exist_ok=True);dist=Path(sys.argv[1])/'dist'
m=onnx.load(str(next((Path(rapidocr.__file__).parent/'models').glob('PP-OCRv6_rec*.onnx'))))
(out/'chars.txt').write_text({p.key:p.value for p in m.metadata_props}['character'],'utf8')       # the browser API cannot read model metadata
del m.metadata_props[:]
onnx.save(convert_float_to_float16(m,keep_io_types=True),str(out/'reader.onnx'))                   # half the size, same readings on our clips
# One self-contained script. The stock build imports an .mjs file, which the Android shell serves with the wrong type.
shutil.copy(dist/'ort.wasm.bundle.min.mjs',out/'ort.js');shutil.copy(dist/'ort-wasm-simd-threaded.wasm',out/'ort.wasm')
for f in sorted(out.iterdir()):print(f.name,round(f.stat().st_size/1e6,2),'MB')
