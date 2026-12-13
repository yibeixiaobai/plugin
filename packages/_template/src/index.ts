import type { Context } from '@winkoo/cordis'

export const name = 'example-plugin'

export function apply(ctx: Context): void {
  // Register your plugin capabilities here.
  ctx.logger.info('Example plugin loaded')
}
