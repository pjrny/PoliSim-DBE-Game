#!/usr/bin/env node
/* Dependency-free static preview server. Serves only this Observatory directory. */
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');
var ROOT = fs.realpathSync(__dirname);
var TYPES = {
  '.css': 'text/css; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.pdf': 'application/pdf', '.png': 'image/png', '.ico': 'image/x-icon'
};

function parseArgs(argv) {
  var options = { host: '127.0.0.1', port: 7100, strictPort: false };
  for (var i = 0; i < argv.length; i++) {
    var arg = argv[i];
    var match = /^--(host|port)(?:=(.*))?$/.exec(arg);
    if (match) {
      var key = match[1];
      var value = match[2];
      if (value == null && argv[i + 1] && !/^--/.test(argv[i + 1])) value = argv[++i];
      if (key === 'host') options.host = value == null || value === '' ? '0.0.0.0' : value;
      else {
        if (value == null || !/^\d+$/.test(value)) throw new Error('--port requires an integer from 0 to 65535.');
        options.port = Number(value);
      }
    } else if (arg === '--strictPort' || arg === '--strict-port') options.strictPort = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error('Unknown preview option: ' + arg);
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) throw new Error('--port requires an integer from 0 to 65535.');
  return options;
}

function response(res, status, message, method, headers) {
  var body = Buffer.from(message + '\n');
  res.writeHead(status, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' }, headers || {}));
  res.end(method === 'HEAD' ? undefined : body);
}

function createStaticServer() {
  return http.createServer(function (req, res) {
    var method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response(res, 405, 'Method not allowed.', method, { Allow: 'GET, HEAD' });
      return;
    }
    var rawPath = String(req.url || '/').split('?')[0].split('#')[0];
    var decoded;
    try { decoded = decodeURIComponent(rawPath); } catch (_) {
      response(res, 400, 'Malformed URL encoding.', method);
      return;
    }
    if (!decoded.startsWith('/') || decoded.indexOf('\0') >= 0 || decoded.indexOf('\\') >= 0 || decoded.split('/').some(function (part) { return part === '..'; })) {
      response(res, 403, 'Path rejected.', method);
      return;
    }
    var segments = decoded.split('/').filter(Boolean);
    if (segments.some(function (part) { return part.charAt(0) === '.'; }) || segments.indexOf('node_modules') >= 0) {
      response(res, 403, 'Private path rejected.', method);
      return;
    }
    var relative = segments.length ? segments.join(path.sep) : 'index.html';
    var candidate = path.resolve(ROOT, relative);
    if (candidate !== ROOT && !candidate.startsWith(ROOT + path.sep)) {
      response(res, 403, 'Path rejected.', method);
      return;
    }
    fs.realpath(candidate, function (realError, realPath) {
      if (realError) {
        response(res, realError.code === 'ENOENT' || realError.code === 'ENOTDIR' ? 404 : 403, realError.code === 'ENOENT' || realError.code === 'ENOTDIR' ? 'File not found.' : 'Path rejected.', method);
        return;
      }
      if (!realPath.startsWith(ROOT + path.sep)) {
        response(res, 403, 'Path rejected.', method);
        return;
      }
      fs.stat(realPath, function (statError, stat) {
        if (statError || !stat.isFile()) {
          response(res, 404, 'File not found.', method);
          return;
        }
        var headers = {
          'Content-Type': TYPES[path.extname(realPath).toLowerCase()] || 'application/octet-stream',
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'"
        };
        res.writeHead(200, headers);
        if (method === 'HEAD') { res.end(); return; }
        var stream = fs.createReadStream(realPath);
        stream.on('error', function () { if (!res.headersSent) response(res, 500, 'Read failed.', method); else res.destroy(); });
        stream.pipe(res);
      });
    });
  });
}

function start() {
  var options;
  try { options = parseArgs(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; return; }
  if (options.help) {
    console.log('Usage: npm run dev -- [--host [address]] [--port number] [--strictPort]\nDefault: http://127.0.0.1:7100/');
    return;
  }
  var server = createStaticServer();
  var sockets = new Set();
  server.on('connection', function (socket) {
    sockets.add(socket);
    socket.on('close', function () { sockets.delete(socket); });
  });
  server.on('error', function (error) { console.error('Preview server failed: ' + error.message); process.exitCode = 1; });
  server.listen(options.port, options.host, function () {
    var address = server.address();
    var host = options.host === '0.0.0.0' || options.host === '::' ? '127.0.0.1' : options.host;
    console.log('PoliSim Evidence Observatory: http://' + host + ':' + address.port + '/');
  });
  var closing = false;
  function close() {
    if (closing) return;
    closing = true;
    server.close(function () { process.exitCode = 0; });
    if (server.closeIdleConnections) server.closeIdleConnections();
    setTimeout(function () {
      sockets.forEach(function (socket) { socket.destroy(); });
    }, 3000).unref();
  }
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
  return server;
}

if (require.main === module) start();
module.exports = { createStaticServer: createStaticServer, parseArgs: parseArgs, root: ROOT };
