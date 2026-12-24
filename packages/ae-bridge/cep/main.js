/*
 * Optional CEP HTTP Bridge Server (runs inside Adobe After Effects CEP Node.js context)
 * Listens strictly on 127.0.0.1 with a random per-session Bearer token.
 */
(function () {
  var http = require("http");
  var fs = require("fs");
  var path = require("path");
  var os = require("os");
  var crypto = require("crypto");

  var cs = new CSInterface();
  var token = crypto.randomBytes(24).toString("hex");
  var homeDir = process.env.AE_BRIDGE_HOME || path.join(os.homedir(), ".ae-bridge");
  var endpointFile = path.join(homeDir, "cep-endpoint.json");

  function setUi(status, meta, ok) {
    var s = document.getElementById("status");
    var m = document.getElementById("meta");
    var d = document.getElementById("dot");
    if (s) s.textContent = status;
    if (m) m.textContent = meta;
    if (d) d.style.background = ok ? "#34d399" : "#f87171";
  }

  function isAuthorized(req) {
    var auth = req.headers.authorization || "";
    return auth === "Bearer " + token;
  }

  var server = http.createServer(function (req, res) {
    res.setHeader("Content-Type", "application/json");
    if (!isAuthorized(req)) {
      res.statusCode = 401;
      res.end(JSON.stringify({ ok: false, error: { code: "CEP_AUTH_FAILED", message: "Unauthorized" } }));
      return;
    }
    if (req.method === "GET" && req.url === "/health") {
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, transport: "cep", pid: process.pid }));
      return;
    }
    if (req.method === "POST" && req.url === "/execute") {
      var body = "";
      req.on("data", function (chunk) { body += chunk; });
      req.on("end", function () {
        var escaped = JSON.stringify(body);
        var script = "$.global.AE_BRIDGE ? $.global.AE_BRIDGE.executeJsonString(" + escaped + ") : '{\"ok\":false,\"error\":{\"code\":\"AE_UNREACHABLE\",\"message\":\"ae-bridge-core.jsx not loaded\"}}'";
        cs.evalScript(script, function (result) {
          res.statusCode = 200;
          res.end(result || JSON.stringify({ ok: false, error: { code: "JSX_ERROR", message: "Empty evalScript result" } }));
        });
      });
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Not found" } }));
  });

  server.listen(0, "127.0.0.1", function () {
    var addr = server.address();
    fs.mkdirSync(homeDir, { recursive: true });
    fs.writeFileSync(endpointFile, JSON.stringify({
      host: "127.0.0.1",
      port: addr.port,
      token: token,
      pid: process.pid,
      version: "1.0.0"
    }, null, 2));
    setUi("CEP Bridge Online", "Listening on 127.0.0.1:" + addr.port + " (token secured)", true);
  });

  window.addEventListener("beforeunload", function () {
    try { fs.unlinkSync(endpointFile); } catch (e) {}
    try { server.close(); } catch (e) {}
  });
})();
