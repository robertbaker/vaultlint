import base from "@r5industries/presets/oxlint";

export default {
  ...base,
  env: { ...base.env, node: true, es2026: true },
  ignorePatterns: [...base.ignorePatterns, "**/test-results/**", "**/playwright-report/**"],
};
