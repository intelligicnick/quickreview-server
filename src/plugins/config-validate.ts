import { BadRequestException } from '@nestjs/common';
import { ERROR_CODES } from '../common/constants';
import type { BusinessPluginConfig, PluginConfigSchema } from './plugin-listing.types';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export function validatePluginConfig(
  raw: unknown,
  schema: PluginConfigSchema | undefined,
): BusinessPluginConfig {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Config must be an object',
    });
  }
  const input = raw as Record<string, unknown>;
  if (!schema?.fields?.length) {
    const { byLocation, ...rest } = input;
    const out: BusinessPluginConfig = { ...rest };
    if (byLocation != null) {
      if (typeof byLocation !== 'object' || Array.isArray(byLocation)) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'byLocation must be an object',
        });
      }
      out.byLocation = byLocation as Record<string, Record<string, unknown>>;
    }
    return out;
  }

  const out: BusinessPluginConfig = {};
  const businessFields = schema.fields.filter((f) => f.scope !== 'location');
  for (const field of businessFields) {
    const val = input[field.key];
    out[field.key] = coerceField(field.key, field.type, val, field.default, field.maxLength);
  }

  if (input.byLocation != null) {
    if (typeof input.byLocation !== 'object' || Array.isArray(input.byLocation)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'byLocation must be an object',
      });
    }
    const byLoc: Record<string, Record<string, unknown>> = {};
    const locFields = schema.fields.filter((f) => f.scope === 'location');
    for (const [locId, locRaw] of Object.entries(input.byLocation as Record<string, unknown>)) {
      if (typeof locRaw !== 'object' || locRaw === null || Array.isArray(locRaw)) continue;
      const locOut: Record<string, unknown> = {};
      for (const field of locFields.length ? locFields : schema.fields) {
        const val = (locRaw as Record<string, unknown>)[field.key];
        locOut[field.key] = coerceField(
          field.key,
          field.type,
          val,
          field.default,
          field.maxLength,
        );
      }
      byLoc[locId] = locOut;
    }
    out.byLocation = byLoc;
  }

  for (const key of Object.keys(input)) {
    if (key === 'byLocation') continue;
    if (!(key in out)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Unknown config field: ${key}`,
      });
    }
  }

  return out;
}

function coerceField(
  key: string,
  type: string,
  val: unknown,
  defaultVal: string | boolean | undefined,
  maxLength?: number,
): unknown {
  if (val === undefined || val === null) {
    if (defaultVal !== undefined) return defaultVal;
    if (type === 'boolean') return false;
    if (type === 'string' || type === 'textarea' || type === 'color') return '';
    return undefined;
  }
  if (type === 'boolean') {
    if (typeof val !== 'boolean') {
      throw fieldError(key, 'boolean');
    }
    return val;
  }
  if (type === 'string' || type === 'textarea') {
    if (typeof val !== 'string') throw fieldError(key, 'string');
    const trimmed = val.trim();
    if (maxLength && trimmed.length > maxLength) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `${key} exceeds max length`,
      });
    }
    return trimmed;
  }
  if (type === 'color') {
    if (typeof val !== 'string') throw fieldError(key, 'color');
    const c = val.trim();
    if (c && !HEX_COLOR.test(c)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `${key} must be a hex colour (#RRGGBB)`,
      });
    }
    return c;
  }
  return val;
}

function fieldError(key: string, expected: string): BadRequestException {
  return new BadRequestException({
    code: ERROR_CODES.VALIDATION_ERROR,
    message: `${key} must be ${expected}`,
  });
}

/** Merge business defaults with per-location overrides for rendering. */
export function resolveConfigForLocation(
  config: BusinessPluginConfig,
  locationId?: string,
): Record<string, unknown> {
  const base = { ...config };
  delete base.byLocation;
  if (!locationId || !config.byLocation?.[locationId]) {
    return base;
  }
  return { ...base, ...config.byLocation[locationId] };
}