const { control, run } = require("./devices");
const actions = [
  "screen",
  "tap",
  "swipe",
  "home",
  "back",
  "recents",
  "dark",
  "light",
];
const spec = {
  type: "function",
  name: "gpcode_device",
  description:
    "Operate the emulator explicitly enabled by the user. Read screen before acting. Android coordinates are pixels, iOS idb uses points. points is [] except for tap [x,y] or swipe [x,y,x2,y2]. Android supports back, home and recents. iOS supports dark and light.",
  inputSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: actions },
      points: { type: "array", items: { type: "integer" } },
    },
    required: ["action", "points"],
    additionalProperties: false,
  },
};
async function execute(d, args, perform = control, iosRun = run) {
  const { action, points = [] } = args;
  if (!d?.on || !actions.includes(action)) throw Error("Cihaz izni yok");
  const n = action === "tap" ? 2 : action === "swipe" ? 4 : 0;
  if (
    !Array.isArray(points) ||
    points.length !== n ||
    !points.every((x) => Number.isInteger(x) && x >= 0 && x <= 16384)
  )
    throw Error("Koordinat geçersiz");
  if (action === "screen")
    return { type: "inputImage", imageUrl: await perform(d, "screen", {}) };
  if (n && d.kind === "ios")
    await iosRun("idb", ["ui", action, ...points.map(String), "--udid", d.id]);
  else await perform(d, n ? "gesture" : action, { points });
  return { type: "inputText", text: "OK" };
}
async function respond(c, m) {
  let result;
  try {
    const p = m.params;
    if (
      !c.device ||
      !c.state.busy ||
      p.tool !== spec.name ||
      p.threadId !== c.thread ||
      !c.turn ||
      p.turnId !== c.turn
    )
      throw Error();
    const item = await execute(c.device, p.arguments);
    result = { success: true, contentItems: [item] };
  } catch {
    result = {
      success: false,
      contentItems: [
        {
          type: "inputText",
          text: "Device unavailable or action denied. Ask the user to check device permissions and tools.",
        },
      ],
    };
  }
  if (!c.dead) c.write({ id: m.id, result });
}
module.exports = { spec, execute, respond };
