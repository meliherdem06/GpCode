// Isolate Expo's native capture module from Electron. Dispatch in memory, without opening a TCP listener.
const hub = import("../../device-hub/dist/server/index.mjs");
process.on("message", async ({ seq, op, id, name }) => {
  try {
    const prefix = "/vendor/serve-sim";
    const routes = {
      boot: ["/api/devices/boot", { platform: "ios", id, name }],
      attach: [prefix + "/grid/api/start", { udid: id }],
      shutdown: [prefix + "/grid/api/shutdown", { udid: id }],
      screen: [prefix + "/api/screenshot?device=" + encodeURIComponent(id)],
    };
    const [url, body] = routes[op];
    const response = await (
      await hub
    ).default(
      new Request("http://127.0.0.1" + url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    if (!response?.ok)
      throw Error("Expo Device Hub " + op + " " + response?.status);
    if (op === "screen") {
      const image = Buffer.from(await response.arrayBuffer());
      if (
        image.toString("ascii", 1, 4) !== "PNG" &&
        image.readUInt16BE(0) !== 0xffd8
      )
        throw Error("Geçersiz ekran görüntüsü");
      process.send({
        seq,
        image:
          "data:image/" +
          (image[0] === 255 ? "jpeg" : "png") +
          ";base64," +
          image.toString("base64"),
      });
    } else {
      const result = await response.json();
      if (!result.ok) throw Error(result.error || "Expo Device Hub " + op);
      process.send({ seq });
    }
  } catch (e) {
    if (process.connected) process.send({ seq, error: e.message });
  }
});
process.on("disconnect", async () => {
  try {
    await (await hub).shutdownServeSim();
  } finally {
    process.exit();
  }
});
