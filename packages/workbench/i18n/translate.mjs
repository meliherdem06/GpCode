// GT entries may contain rich text, plural rules or named placeholders.
// Only reorder known templates. Pass every other structured entry through.
export function localize(catalog, words, translations = {}) {
  const templates = new Map([
    ['["Set up ",["provider"]]', ([, name]) => [name, " kurulumunu başlat"]],
    ['["Set up ",["agent"]]', ([, name]) => [name, " kurulumunu başlat"]],
    [
      '["Dismiss ",["provider"]," setup"]',
      ([, name]) => [name, " kurulumunu kapat"],
    ],
    [
      '["Refresh ",["provider"]," provider status"]',
      ([, name]) => [name, " durumunu yenile"],
    ],
    [
      '[["provider"]," is not signed in on ",["computer"]]',
      ([name, , computer]) => [
        computer,
        " üzerinde ",
        name,
        " oturumu açılmamış",
      ],
    ],
    [
      '["Set up your agents on ",["computer"],"."]',
      ([, computer]) => [computer, " üzerinde aracıları kurun."],
    ],
    [
      '[["provider"]," provider status"]',
      ([name]) => [name, " sağlayıcı durumu"],
    ],
    [
      '["What should we build in ",["project"],"?"]',
      ([, name]) => [name, " projesinde ne geliştirelim?"],
    ],
    [
      '["New thread in ",["project"]]',
      ([, name]) => [name, " projesinde yeni sohbet"],
    ],
    ['["Worked for ",["duration"]]', ([, duration]) => [duration, " çalıştı"]],
    ['["Permissions: ",["mode"]]', ([, mode]) => ["İzinler: ", mode]],
    ['["Permissions: ",["label"]]', ([, label]) => ["İzinler: ", label]],
    [
      '["Permissions: ",["mode"],". ",["description"]]',
      ([, mode, , description]) => ["İzinler: ", mode, ". ", description],
    ],
    [
      '[{"i":1,"v":"v"}," of ",{"i":2,"v":"v"}," on"]',
      ([enabled, , total]) => [enabled, " / ", total, " etkin"],
    ],
    ['[["count"],"m ago"]', ([count]) => [count, " dk önce"]],
    ['[["count"],"h ago"]', ([count]) => [count, " sa önce"]],
    ['[["count"],"d ago"]', ([count]) => [count, " gün önce"]],
    ['[["days"],"d ago"]', ([days]) => [days, " gün önce"]],
    [
      '[["label"],": ",["remaining"],"% left"]',
      ([label, , left]) => [label, ": %", left, " kaldı"],
    ],
    [
      '[["label"],": ",["remaining"],"% left, ",["resetsIn"]]',
      ([label, , left, , reset]) => [label, ": %", left, " kaldı, ", reset],
    ],
    [
      '[["usedTokens"]," tokens used"]',
      ([used]) => [used, " belirteç kullanıldı"],
    ],
    [
      '["Context: ",["usedTokens"]," tokens used"]',
      ([, used]) => ["Bağlam: ", used, " belirteç kullanıldı"],
    ],
  ]);
  return Object.fromEntries(
    Object.entries(catalog).map(([key, value]) => {
      const translated = Object.hasOwn(translations, key) ? translations[key] : value;
      if (typeof value === "string")
        return [key, Object.hasOwn(words, value) ? words[value] : translated];
      return [key, templates.get(JSON.stringify(value))?.(value) ?? translated];
    }),
  );
}
