// Starlight ships no declarations for its build-time virtual modules, and tsc type-checks the
// Starlight .astro components that the overrides import.
declare module "virtual:starlight/*";
declare module "virtual:starlight/user-config" {
  const config: import("@astrojs/starlight/types").StarlightConfig;
  export default config;
}
