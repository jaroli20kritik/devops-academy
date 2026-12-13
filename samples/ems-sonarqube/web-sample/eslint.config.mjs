import sonarjs from "eslint-plugin-sonarjs";
export default [
  sonarjs.configs.recommended,
  { languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { fetch: "readonly" } } },
];
