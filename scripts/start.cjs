require(
  process.platform === "win32"
    ? "../platforms/windows/build.cjs"
    : "../platforms/macos/start.cjs",
);
