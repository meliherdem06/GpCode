const { randomUUID, timingSafeEqual } = require("node:crypto");
const { createServer } = require("node:http");
const { spawn } = require("node:child_process");

const position = {
  frame: { type: "string", description: "Frame ID returned by screenshot." },
  x: { type: "integer", minimum: 0 },
  y: { type: "integer", minimum: 0 },
};
const baseTools = [
  {
    name: "screenshot",
    description:
      "View the shared window selected in GpCode’s Computer Use menu. Returns an image and a frame ID. Take a fresh screenshot after each action.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "click",
    description:
      "Press an accessible control at the specified screenshot coordinates in the approved window.",
    inputSchema: {
      type: "object",
      properties: position,
      required: Object.keys(position),
      additionalProperties: false,
    },
  },
  {
    name: "fill",
    description:
      "Replace the value of an accessible text field at the specified screenshot coordinates. Secure fields are excluded.",
    inputSchema: {
      type: "object",
      properties: { ...position, text: { type: "string", maxLength: 4000 } },
      required: [...Object.keys(position), "text"],
      additionalProperties: false,
    },
  },
];

function invoke(helper, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(helper, [], {
      windowsHide:true,
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      stdio: ["pipe", "pipe", "ignore"],
    });
    child.once("error", reject);
    child.stdin.on("error", reject);
    const chunks = [];
    let size = 0;
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > 12 * 1024 * 1024) child.kill();
      else chunks.push(chunk);
    });
    child.once("close", (code) => {
      if (code !== 0) return reject(Error("shared window helper stopped."));
      try {
        const value = JSON.parse(Buffer.concat(chunks));
        if (value.error) return reject(Error(value.error));
        resolve(value);
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(args));
  });
}

function computerUse(
  helper,
  run = (args, signal) => invoke(helper, args, signal),
) {
  const tools = [...baseTools];
  if (helper?.endsWith("/GpComputerUse")) {
    tools.push({
      ...baseTools[2], name: "type",
      description: "Insert text at the selection in the focused, non-secure text control under the specified screenshot coordinates.",
    });
  }
  const authorization = Buffer.from(`Bearer ${randomUUID()}`);
  let grant, frame, active;
  let revision = 0;

  function revoke() {
    revision++;
    grant = frame = undefined;
    active?.abort();
  }

  async function call(name, args) {
    if (!grant)
      throw Error(
        "GpCode: choose and share a window in the Computer Use menu first.",
      );
    if (active) throw Error("A window action is already in progress.");
    const tool = tools.find((tool) => tool.name === name);
    if (
      !tool ||
      !args ||
      Array.isArray(args) ||
      typeof args !== "object" ||
      Object.keys(args).some(
        (key) => !Object.hasOwn(tool.inputSchema.properties, key),
      )
    )
      throw Error("Invalid window tool arguments.");

    const request = { action: name, window: grant.window, owner: grant.owner };
    const source = frame;
    frame = undefined;
    if (name !== "screenshot") {
      if (
        !source ||
        args.frame !== source.id ||
        !Number.isInteger(args.x) ||
        !Number.isInteger(args.y) ||
        args.x < 0 ||
        args.y < 0 ||
        args.x >= source.width ||
        args.y >= source.height
      )
        throw Error(
          "Take a fresh screenshot and use coordinates within that image.",
        );
      if (
        (name === "fill" || name === "type") &&
        (typeof args.text !== "string" || args.text.length > 4000)
      )
        throw Error("Invalid text value.");
      Object.assign(request, {
        x: (args.x + 0.5) / source.width,
        y: (args.y + 0.5) / source.height,
        geometry: source.geometry,
        text: args.text,
      });
    }

    const operation = (active = new AbortController());
    try {
      const result = await run(request, operation.signal);
      operation.signal.throwIfAborted();
      if (name !== "screenshot")
        return [
          {
            type: "text",
            text: "Action completed. Take a fresh screenshot to verify.",
          },
        ];
      const { image, width, height, geometry } = result;
      frame = { id: randomUUID(), width, height, geometry };
      return [
        {
          type: "text",
          text: `Frame ${frame.id}, ${width} × ${height} pixels.`,
        },
        { type: "image", data: image, mimeType: "image/png" },
      ];
    } finally {
      active = undefined;
    }
  }

  const server = createServer({ requestTimeout: 20000 }, async (req, res) => {
    const header = Buffer.from(req.headers.authorization || "");
    if (
      req.url !== "/mcp" ||
      req.headers.host !== `127.0.0.1:${server.address().port}` ||
      req.headers.origin
    )
      return res.writeHead(403).end();
    if (
      header.length !== authorization.length ||
      !timingSafeEqual(header, authorization)
    )
      return res.writeHead(401).end();
    if (req.method !== "POST")
      return res.writeHead(405, { allow: "POST" }).end();

    let message;
    try {
      let body = "";
      for await (const chunk of req.setEncoding("utf8")) {
        body += chunk;
        if (body.length > 16000) return res.writeHead(413).end();
      }
      message = JSON.parse(body);
    } catch {
      return res.writeHead(400).end();
    }
    if (message?.jsonrpc !== "2.0") return res.writeHead(400).end();
    if (message.id === undefined) return res.writeHead(202).end();
    const { id, method, params } = message;
    const send = (reply) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, ...reply }));
    };
    if (method === "initialize") {
      const version = params?.protocolVersion;
      const supported = ["2025-11-25", "2025-06-18", "2025-03-26"];
      return send({
        result: {
          protocolVersion: supported.includes(version) ? version : supported[0],
          capabilities: { tools: {} },
          serverInfo: { name: "gpcode-computer", version: require("../../package.json").version },
          instructions:
            "Use screenshot first. All actions are limited to the window shared by the user in GpCode.",
        },
      });
    }
    if (method === "ping") return send({ result: {} });
    if (method === "tools/list") return send({ result: { tools } });
    if (method !== "tools/call")
      return send({ error: { code: -32601, message: "Method not found" } });
    try {
      send({
        result: { content: await call(params?.name, params?.arguments ?? {}) },
      });
    } catch (error) {
      send({
        result: {
          isError: true,
          content: [{ type: "text", text: error.message }],
        },
      });
    }
  });

  return {
    get sharedWindow() {
      return grant?.label;
    },
    async share(window, label) {
      const request = ++revision;
      const result = await run(
        { action: "inspect", window },
        new AbortController().signal,
      );
      if (request !== revision) throw Error("Pencere paylaşımı iptal edildi.");
      if (result.pid === process.pid)
        throw Error("GpCode penceresi paylaşılamaz.");
      revoke();
      grant = { window, label, owner: result.owner };
    },
    revoke,
    async start() {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      return {
        type: "http",
        url: `http://127.0.0.1:${server.address().port}/mcp`,
        headers: [
          {
            name: "Authorization",
            value: authorization.toString(),
            sensitive: true,
          },
        ],
      };
    },
    stop() {
      revoke();
      server.close();
      server.closeAllConnections();
    },
  };
}

module.exports = { computerUse };
