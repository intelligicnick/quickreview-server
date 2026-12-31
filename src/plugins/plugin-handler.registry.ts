import { BadRequestException } from '@nestjs/common';
import { ERROR_CODES } from '../common/constants';
import type { PluginHandler, PluginHandlerMeta } from './plugin-handler.interface';
import { qrAppearanceHandler } from './handlers/qr-appearance.handler';
import { quickcommerceRestaurantSuiteHandler } from './handlers/quickcommerce-restaurant-suite.handler';
import { whatsappReviewTemplateHandler } from './handlers/whatsapp-review-template.handler';

const HANDLERS: PluginHandler[] = [
  whatsappReviewTemplateHandler,
  qrAppearanceHandler,
  quickcommerceRestaurantSuiteHandler,
];

const byId = new Map(HANDLERS.map((h) => [h.id, h]));

export function getPluginHandler(handlerId: string): PluginHandler {
  const handler = byId.get(handlerId);
  if (!handler) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: `Unknown plugin handler: ${handlerId}`,
    });
  }
  return handler;
}

export function listPluginHandlers(): PluginHandlerMeta[] {
  return HANDLERS.map(({ validateConfig: _v, getContrib: _g, onUninstall: _u, ...meta }) => meta);
}

export function assertHandlerId(handlerId: string): void {
  if (!byId.has(handlerId)) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: `Unknown plugin handler: ${handlerId}`,
    });
  }
}