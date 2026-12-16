"""Rebuild the PenLab runtime assets. Adapted from MatFaye/PenLab 230e2c1 research/render/web/build.py.
Python packages: rapidocr==3.10.1 onnx==1.23.2 onnxruntime==1.32.0
npm pack onnxruntime-web@1.31.1 && tar xzf onnxruntime-web-1.31.1.tgz
python research/build_ocr.py package
The license notices in docs/ocr must accompany all distributions.
"""
import argparse,hashlib,shutil,gzip
from importlib.metadata import distribution
from pathlib import Path
import onnx
from onnxruntime.transformers.float16 import convert_float_to_float16
out=Path(__file__).resolve().parents[1]/'docs/ocr/assets'
out.mkdir(parents=True,exist_ok=True)
args=argparse.ArgumentParser()
args.add_argument('package',type=Path)
dist=args.parse_args().package/'dist'
def verify(p,sha):
    if hashlib.sha256(p.read_bytes()).hexdigest()!=sha:raise ValueError('Unexpected artifact: '+str(p))
model=distribution('rapidocr').locate_file('rapidocr/models/PP-OCRv6_rec_small.onnx')
verify(model,'6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884')
m=onnx.load(str(model))
chars={p.key:p.value for p in m.metadata_props}['character']
(out/'chars.txt').write_bytes(chars.encode('utf-8'))
del m.metadata_props[:]
m=convert_float_to_float16(m,keep_io_types=True)
m.doc_string=('PenLab 2026-12-16. PP-OCRv6 small recognition model converted to ONNX by RapidOCR. '
              'PenLab extracted the alphabet, converted weights to FP16 and kept FP32 inputs/outputs. '
              'Upstream weights copyright Baidu and/or applicable PaddleOCR rights holders. Apache-2.0.')
onnx.save(m,str(out/'reader.onnx'))
for f,d,h in [
    ('ort.wasm.bundle.min.mjs','ort.js','51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd'),
    ('ort-wasm-simd-threaded.wasm','ort.wasm','4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d')]:
    verify(dist/f,h)
    if d.endswith('.wasm'):
        (out/'runtime.bin').write_bytes(gzip.compress((dist/f).read_bytes(),compresslevel=7,mtime=0))
    else:shutil.copyfile(dist/f,out/d)
for p in sorted(out.glob('*')):print(hashlib.sha256(p.read_bytes()).hexdigest(),p.name)
