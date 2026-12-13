"""Browser tests for the till (Windows, uses Microsoft Edge headless).

Run:  python build.py   then   python tests/run.py
Serves this folder on localhost, drives the pages in real time, and prints the results the pages post back.
"""
import os, pathlib, shutil, subprocess, sys, tempfile, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

root = pathlib.Path(__file__).resolve().parent.parent
tests = root / "tests"; work = tests / "_work"
shutil.rmtree(work, ignore_errors=True); work.mkdir()
page = (root / "src" / "till.html").read_text(encoding="utf-8").replace(
    "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js", "/xlsx.full.min.js")
head = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0;font:14px system-ui}[hidden]{display:none!important}img{max-width:100%}</style></head><body>'
edge = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not os.path.exists(edge):
    edge = r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"

results = {}
class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(root), **k)
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); body = self.rfile.read(n).decode("utf-8", "replace")
        results[parse_qs(urlparse(self.path).query).get("name", ["?"])[0]] = body
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base_url = f"http://127.0.0.1:{srv.server_address[1]}/"

def drive(url, name, wait=60):
    prof = tempfile.mkdtemp(prefix="edge-till-")
    p = subprocess.Popen([edge, "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={prof}", "--remote-debugging-port=0", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    t0 = time.time()
    while name not in results and time.time() - t0 < wait: time.sleep(0.25)
    p.kill(); time.sleep(0.5); shutil.rmtree(prof, ignore_errors=True)
    return results.get(name)

# 1. end-to-end test of the page logic and screens
(work / "e2e.html").write_text(head + "<script>window.__TILL_TEST__=true</script>" + page + "<script>" + (tests / "e2e.js").read_text(encoding="utf-8") + "</script></body></html>", encoding="utf-8")
e2e = drive(base_url + "tests/_work/e2e.html", "e2e") or "NO TEST OUTPUT (e2e)"
print(e2e if "--verbose" in sys.argv else "\n".join(l for l in e2e.splitlines() if not l.startswith("PASS")))

# 2. the built app: boots alone, loads the starter menu, saves an order, keeps it across a reload, exports, works offline
site = work / "site"; site.mkdir()
for n in ["index.html", "firebase-config.js", "sw.js", "manifest.webmanifest", "xlsx.full.min.js", "icon-180.png", "icon-512.png"]:
    shutil.copyfile(root / n, site / n)
probe = """<script>
(async function(){
  function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
  var T=window.__till, lines=[], first=!sessionStorage.getItem('probe2');
  for(var i=0;i<40 && !document.querySelectorAll('.item').length;i++) await wait(150);
  var names=Array.prototype.map.call(document.querySelectorAll('.item .n'),function(e){return e.textContent;});
  lines.push((first?'FIRST LOAD':'AFTER RELOAD')+': items='+names.length+' first='+names[0]+' last='+names[names.length-1]);
  lines.push('  status='+document.getElementById('status-text').textContent+' | banner hidden='+document.getElementById('local-banner').hidden+' | xlsx library='+(typeof XLSX));
  if(first){
    document.querySelector('.item').click(); document.querySelector('[data-pay="qr"]').click(); document.getElementById('save-order').click(); await wait(600);
    lines.push('  toast='+document.getElementById('toast-host').textContent);
    var reg=null; try{ reg=await Promise.race([navigator.serviceWorker.ready, wait(6000)]); }catch(e){}
    lines.push('  offline worker='+(reg&&reg.active?'active':'not active'));
    sessionStorage.setItem('probe2','1'); sessionStorage.setItem('probe1', lines.join('\\n')); location.reload(); return;
  }
  T.setView('day'); await wait(500);
  lines.push('  day sales after reload='+document.getElementById('day-sales').textContent+' orders='+document.getElementById('day-count').textContent);
  var built=await T.loadExport(), bytes=built?XLSX.write(built.wb,{bookType:'xlsx',type:'array'}).byteLength:0;
  lines.push('  excel export: orders='+(built&&built.orders)+' bytes='+bytes);
  var cached=null; try{ var ks=await caches.keys(); var c=await caches.open(ks[0]); cached=(await c.keys()).length; }catch(e){}
  lines.push('  offline cache entries='+cached);
  fetch('/result?name=standalone',{method:'POST',body:sessionStorage.getItem('probe1')+'\\n'+lines.join('\\n')});
})();
</script>"""
(site / "index.html").write_text((site / "index.html").read_text(encoding="utf-8").replace("</body></html>", probe + "</body></html>"), encoding="utf-8")
print("STANDALONE BUILD\n" + (drive(base_url + "tests/_work/site/index.html", "standalone", 45) or "NO OUTPUT (standalone)"))
srv.shutdown()
shutil.rmtree(work, ignore_errors=True)
