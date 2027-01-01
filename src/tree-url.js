export const GENERATION_OPTIONS = [0, 1, 3, 5, 7, 10];

export function readTreeSettings(search) {
  const params = new URLSearchParams(search);
  function generation(key, fallback) {
    const value = params.get(key);
    return GENERATION_OPTIONS.find((option) => String(option) === value) ?? fallback;
  }
  function toggle(key) {
    return params.get(key)?.toLowerCase() === "y";
  }
  return {
    aboveGenerations: generation("genup", 3),
    belowGenerations: generation("gendown", 1),
    showSiblings: toggle("sibs"),
    showSpouses: toggle("spouses"),
  };
}

export function writeTreeSettings(params, settings) {
  params.set("genup", String(settings.aboveGenerations));
  params.set("gendown", String(settings.belowGenerations));
  params.set("sibs", settings.showSiblings ? "y" : "n");
  params.set("spouses", settings.showSpouses ? "y" : "n");
}
