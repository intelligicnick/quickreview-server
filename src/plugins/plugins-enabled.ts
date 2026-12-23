/** Global kill switch — core app unaffected when false. */
export function pluginsEnabled(): boolean {
  return process.env.PLUGINS_ENABLED !== 'false';
}