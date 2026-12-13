'use strict';
var assert = require('assert');
var http = require('http');
var serverModule = require('../server.js');
var checks = 0;

function check(value, message) { assert.ok(value, message); checks++; }
function request(port, requestPath, method) {
  return new Promise(function (resolve, reject) {
    var req = http.request({ host: '127.0.0.1', port: port, path: requestPath, method: method || 'GET' }, function (res) {
      var chunks = [];
      res.on('data', function (chunk) { chunks.push(chunk); });
      res.on('end', function () { resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }); });
    });
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  var parsed = serverModule.parseArgs(['--host', '127.0.0.1', '--port', '8123', '--strictPort']);
  check(parsed.host === '127.0.0.1' && parsed.port === 8123 && parsed.strictPort, 'CLI host/port forwarding');
  check(serverModule.parseArgs(['--host', '--port=0']).host === '0.0.0.0', 'Bare host option');
  assert.throws(function () { serverModule.parseArgs(['--port', '-1']); }); checks++;
  assert.throws(function () { serverModule.parseArgs(['--unknown']); }); checks++;

  var server = serverModule.createStaticServer();
  await new Promise(function (resolve, reject) { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  var port = server.address().port;
  try {
    var index = await request(port, '/');
    check(index.status === 200 && index.body.indexOf('id="view-reports"') >= 0 && index.body.indexOf('id="view-events"') >= 0, 'Index and new routes served');
    check(index.headers['content-security-policy'].indexOf("object-src 'none'") >= 0, 'Security headers present');
    var payload = await request(port, '/data/observatory_data.js');
    check(payload.status === 200 && payload.body.indexOf('window.OBSERVATORY_DATA=') >= 0, 'File-safe payload served');
    var ledger = await request(port, '/reports/2026-12-12/ledger-index.csv');
    check(ledger.status === 200 && ledger.body.indexOf('monte_carlo.json') >= 0, 'Real downloadable ledger served');
    var head = await request(port, '/reports/2026-12-12/monte_carlo_summary.csv', 'HEAD');
    check(head.status === 200 && head.body === '' && Number(head.headers['content-length']) > 0, 'HEAD downloads have no body');
    check((await request(port, '/missing-file.json')).status === 404, 'Missing files return 404');
    check((await request(port, '/%2e%2e/%2e%2e/etc/passwd')).status === 403, 'Encoded traversal rejected');
    check((await request(port, '/..%2f..%2fjs%2fengine.js')).status === 403, 'Encoded separators rejected');
    check((await request(port, '/.work/mc-smoke/monte_carlo.json')).status === 403, 'Scratch space not public');
    check((await request(port, '/node_modules/example/index.js')).status === 403, 'Dependency directory not public');
    var post = await request(port, '/', 'POST');
    check(post.status === 405 && post.headers.allow === 'GET, HEAD', 'Writes rejected');
    check((await request(port, '/%ZZ')).status === 400, 'Malformed encoding rejected');
  } finally {
    await new Promise(function (resolve) { server.close(resolve); if (server.closeIdleConnections) server.closeIdleConnections(); });
  }
  check(!server.listening, 'Server closes cleanly');
  console.log('Static server tests: ' + checks + ' passed.');
}

main().catch(function (error) { console.error(error.stack || error); process.exitCode = 1; });
