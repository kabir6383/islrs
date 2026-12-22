const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const os = require('os');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const extDir = 'C:\\Users\\muthu\\OneDrive - ELCOT\\Desktop\\islrs\\chrome-extension';
const userData = path.join(os.tmpdir(), 'chrome_cdp_node_' + Date.now());

const chrome = spawn(chromePath, [
  '--headless=new',
  '--enable-automation',
  '--test-type',
  '--remote-debugging-port=9225',
  '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${userData}`,
  `--load-extension=${extDir}`,
  '--enable-logging=stderr',
  '--v=1',
  'about:blank'
]);

let stderrData = '';
chrome.stderr.on('data', (d) => {
  stderrData += d.toString();
});

async function run() {
  await new Promise(r => setTimeout(r, 2500));
  
  const ver = await new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9225/json/version', res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
  
  console.log('Connected to Chrome. WebSocketDebuggerUrl:', ver.webSocketDebuggerUrl);
  
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let msgId = 1;
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      const handler = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.id === id) {
          ws.removeEventListener('message', handler);
          resolve(msg.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  // Discover targets
  const targets = await send('Target.getTargets');
  console.log('\n--- ALL TARGETS ---');
  for (const t of targets.targetInfos) {
    console.log(`[${t.type}] title: "${t.title}" url: ${t.url} targetId: ${t.targetId}`);
  }

  ws.close();
  chrome.kill();

  console.log('\n--- STDERR EXTENSION LOGS ---');
  const lines = stderrData.split('\n');
  for (const line of lines) {
    if (/extension|manifest|warning|error|islrs|signbridge|content_script/i.test(line)) {
      console.log(line);
    }
  }
}

run().catch(err => {
  console.error('Script error:', err);
  chrome.kill();
});
