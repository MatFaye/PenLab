"""Exercise the public UI in an offline Chromium context after terminating the file server.
Only use pre-cropped, consented clips. No reference answers are passed to the application.
Example: python research/browser_test.py --out /tmp/results --chrome /path/to/chrome --clip D1.mp4 D2.mp4 D3.mp4 L3.mp4
"""
import argparse,functools,hashlib,http.server,json,threading,time
from pathlib import Path
from playwright.sync_api import sync_playwright

class Static(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def guess_type(self,path):
        if str(path).endswith(('.bin','.onnx')):return 'application/octet-stream'
        return super().guess_type(path)

def wait(page,limit=900):
    started=time.monotonic()
    page.locator('#stGo').click()
    while page.locator('#stGo').is_disabled():
        if time.monotonic()-started>limit:raise TimeoutError(page.locator('#stStatus').inner_text())
        page.wait_for_timeout(250)
    if not page.locator('#stResult').is_visible():raise RuntimeError(page.locator('#stStatus').inner_text())
    return round(time.monotonic()-started,2)

def save(page,button,path):
    with page.expect_download() as event:page.locator('#'+button).click()
    event.value.save_as(path)
    return json.loads(path.read_text())

def review(page,path):
    page.locator('#logFile').set_input_files(path)
    page.locator('#stGo').wait_for()
    wait(page)
    return page.locator('#stAnswer').inner_text()
def close(page):
    page.locator('#stClose').click()
    page.wait_for_timeout(150)

def run(args):
    args.out.mkdir(exist_ok=True,parents=True)
    root=Path(__file__).resolve().parents[1]/'docs'
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Static,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url='http://127.0.0.1:%d/index.html?lang=zh-CN'%server.server_port
    errors=[]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chrome,headless=True)
        c=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,accept_downloads=True)
        page=c.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.locator('.lead .kicker').filter(has_text='可离线使用').wait_for(timeout=90000)
        print('cache ready',browser.version,flush=True)
        server.shutdown();server.server_close();c.set_offline(True);page.close()
        page=c.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.set_default_timeout(20000)
        for i,file in enumerate(args.clip):
            name='%03d'%(i+1)
            page.locator('#file').set_input_files(file)
            page.locator('#stCrop').fill('100')
            assert page.locator('#stGo').is_disabled()
            page.locator('#stOK').check()
            duration=wait(page)
            assert page.evaluate('document.body.scrollWidth<=innerWidth')
            out=args.out/(name+'.json')
            r=save(page,'stFull',out)
            assert r.get('ocr'),r.get('ocrError')
            assert r['strokes']==save(page,'stSave',args.out/(name+'-strokes.json'))
            assert all(x['kind']=='barrel' for x in r['clip']['rows'])
            assert r['candidates'][0]==page.locator('#stAnswer').inner_text()
            page.locator('#stCompare summary').click()
            buttons=page.locator('#stViews button')
            assert buttons.count()==sum(len(l['views']) for l in r['ocr']['lines'])
            buttons.last.click()
            assert buttons.last.get_attribute('aria-pressed')=='true'
            assert page.evaluate('document.body.scrollWidth<=innerWidth')
            buttons.first.click()
            page.locator('#stCompare summary').click()
            page.locator('#stResult').screenshot(path=args.out/(name+'.png'))
            print(json.dumps(dict(id=name,sha256=hashlib.sha256(file.read_bytes()).hexdigest(),frames=r['frames'],gate=r['gate'],seconds=duration,top=r['candidates'],raw=r['raw'],secondary=r['secondary']['candidates'][:1],agreement=[[s['agreed'],len(s['views'])] for s in r['ocr']['lines']]),ensure_ascii=False),flush=True)
            close(page)
            reread=review(page,out)
            assert reread==r['candidates'][0],(name,reread,r['candidates'])
            close(page)
            print(name,'round trip OK',flush=True)
        for i,file in enumerate(args.logs):
            label='replay-%03d'%(i+1)
            text=review(page,file)
            result=save(page,'stFull',args.out/(label+'.json'))
            assert result.get('ocr'),result.get('ocrError')
            print(label,text,result['raw'],result['candidates'],result['secondary']['candidates'][:1],flush=True)
            close(page)
        page.locator('[data-lang="en"]').click()
        if args.figure:
            text=review(page,args.figure)
            result=save(page,'stFull',args.out/'figure.json')
            print('figure',text,'direct OCR',result['raw'],flush=True)
            assert result.get('ocr') and text=='第一财经'
            page.screenshot(path=args.out/'figure.png');close(page)
        page.locator('#importLog').click()
        page.locator('#pasteBox').fill('[[{"x":0,"y":20},{"x":5,"y":20},{"x":25,"y":20}]]')
        page.locator('#applyLog').click();wait(page)
        print('flat line',page.locator('#stAnswer').inner_text(),flush=True)
        close(page);assert not errors,errors
        print('OK: offline reopen, upload, export, re-import, English UI, pasted strokes, no uncaught errors',flush=True)
        browser.close()
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--clip',type=Path,nargs='+',default=[])
    parser.add_argument('--logs',type=Path,nargs='+',default=[])
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--chrome')
    parser.add_argument('--figure',type=Path)
    run(parser.parse_args())
