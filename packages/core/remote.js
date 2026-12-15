const https = require("node:https"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  crypto = require("node:crypto");
const secret = () => crypto.randomBytes(32).toString("hex");
function addresses() {
  return [
    ...new Set(
      Object.values(os.networkInterfaces())
        .flat()
        .filter(
          (n) =>
            n.family === "IPv4" &&
            !n.internal &&
            /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(
              n.address,
            ),
        )
        .map((n) => n.address),
    ),
  ];
}
async function serve(host, client, approve, onClose = () => {}) {
  const identity = client.identity;
  const pair = secret(),
    deadline = Date.now() + 120000;
  let session,
    closed = false,
    pending = false;
  const tls =
    process.env.GPCODE_TLS_KEY && process.env.GPCODE_TLS_CERT
      ? {
          key: fs.readFileSync(process.env.GPCODE_TLS_KEY),
          cert: fs.readFileSync(process.env.GPCODE_TLS_CERT),
        }
      : await require("selfsigned")
          .generate([{ name: "commonName", value: "GpCode" }], {
            keySize: 2048,
            algorithm: "sha256",
            extensions: [
              { name: "subjectAltName", altNames: [{ type: 7, ip: host }] },
            ],
          })
          .then((p) => ({ key: p.private, cert: p.cert }));
  const fingerprint = new crypto.X509Certificate(tls.cert).fingerprint256;
  let origin, expiry;
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(expiry);
    server.close();
    server.closeAllConnections();
    onClose();
  }
  const server = https.createServer(
    { ...tls, minVersion: "TLSv1.2" },
    async (req, res) => {
      const send = (code, data) => {
        res.writeHead(code, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      try {
        if (
          closed ||
          client.dead ||
          client.identity !== identity ||
          !client.state.connected
        )
          return send(403, {});
        if (
          "https://" + req.headers.host !== origin ||
          (req.headers.origin && req.headers.origin !== origin)
        )
          return send(403, {});
        if (
          req.method === "GET" &&
          [
            "/",
            "/mobile.css",
            "/mobile.js",
            "/app.webmanifest",
            "/icon.svg",
          ].includes(req.url)
        ) {
          const name = req.url === "/" ? "mobile.html" : req.url.slice(1);
          res.setHeader(
            "Content-Type",
            {
              html: "text/html",
              css: "text/css",
              js: "text/javascript",
              webmanifest: "application/manifest+json",
              svg: "image/svg+xml",
            }[name.split(".")[1]] + "; charset=utf-8",
          );
          return res.end(fs.readFileSync(path.join(__dirname, "../../apps/desktop/mobile", name)));
        }
        if (req.method !== "POST" || req.headers.origin !== origin)
          return send(403, {});
        const auth = req.headers.authorization;
        if (req.url === "/pair") {
          if (
            pending ||
            session ||
            Date.now() > deadline ||
            auth !== "Bearer " + pair
          )
            return send(403, {});
          pending = true;
          try {
            if (!(await approve(req.socket.remoteAddress)) || closed)
              return send(403, {});
            session = secret();
            clearTimeout(expiry);
            expiry = setTimeout(close, 3600000);
            return send(200, { session });
          } finally {
            pending = false;
          }
        }
        if (!session || auth !== "Bearer " + session || req.url !== "/api")
          return send(403, {});
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 40000) return send(413, {});
        }
        const { op, index, text, model, target } = JSON.parse(body);
        const s = client.state;
        if (
          closed ||
          client.dead ||
          identity !== client.identity ||
          !s.connected
        )
          return send(403, {});
        if (op !== "state") {
          if (
            s.device ||
            s.writable ||
            (s.busy && !["stop", "queue", "pause"].includes(op)) ||
            s.index !== index
          )
            return send(409, {});
          if (
            op === "chat" &&
            Number.isInteger(target) &&
            target >= -1 &&
            target < s.titles.length
          )
            client.switchChat(target);
          else if (op === "plan" && !s.queue?.length)
            client.update({ plan: !s.plan, steps: [] });
          else if (op === "pause") {
            client.update({ paused: !s.paused });
            require("./tasks").drain(client);
          } else if (op === "queue" && typeof text === "string")
            require("./tasks").enqueue(client, text);
          else if (op === "model") client.choose(model);
          else if (op === "send" && typeof text === "string" && text.trim())
            await client.send(text);
          else if (op === "stop" && client.turn)
            await client.rpc("turn/interrupt", {
              threadId: client.thread,
              turnId: client.turn,
            });
          else return send(400, {});
        }
        send(200, {
          index: s.index,
          titles: s.titles,
          messages: s.messages,
          models: s.models,
          model: s.model,
          limits: s.limits,
          busy: s.busy,
          plan: s.plan,
          steps: s.steps,
          paused: s.paused,
          queue: s.queue,
          jobs: s.jobs,
          needsReply: !!s.question,
          locked: !!(s.device || s.writable),
        });
      } catch {
        send(400, {});
      }
    },
  );
  server.requestTimeout = 15000;
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(0, host, ok);
  });
  origin = "https://" + host + ":" + server.address().port;
  expiry = setTimeout(close, 120000);
  return { url: origin + "/#" + pair, close, fingerprint, client };
}
module.exports = { addresses, serve };
