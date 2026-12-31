import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { ReorderMenuDto } from './dto/menu.dto';
import { MenuCategory } from './menu-category.entity';
import { MenuItem } from './menu-item.entity';

export function menuWriteLock(manager: EntityManager) {
  return manager.connection.options.type === 'mysql'
    ? { mode: 'pessimistic_write' as const }
    : undefined;
}

// Combo lines are JSON, not foreign keys. Both writers and deletion lock the same item rows.
export async function lockMenuItems(manager: EntityManager, locationId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const rows = await manager.find(MenuItem, {
    where: { locationId, id: In(unique) },
    select: { id: true },
    order: { id: 'ASC' },
    lock: menuWriteLock(manager),
  });
  if (rows.length !== unique.length) throw new NotFoundException('Item not found');
}

export async function reorderMenu(manager: EntityManager, locationId: string, dto: ReorderMenuDto) {
  const { kind, id, position } = dto;
  const target = kind === 'item' ? MenuItem : MenuCategory;
  let categoryId: string | undefined;
  if (kind === 'item') {
    const item = await manager.findOne(MenuItem, {
      where: { locationId, id }, select: { categoryId: true },
    });
    if (!item) throw new NotFoundException('Item not found');
    categoryId = item.categoryId;
  }
  const scope = categoryId ? { locationId, categoryId } : { locationId };
  const rows = await manager.find<MenuCategory | MenuItem>(target, {
    where: scope,
    select: { id: true, sortOrder: true },
    order: { sortOrder: 'ASC', id: 'ASC' },
    lock: menuWriteLock(manager),
  });
  const from = rows.findIndex((row) => row.id === id);
  if (from < 0) throw new NotFoundException(kind === 'item' ? 'Item not found' : 'Category not found');
  if (position > rows.length) {
    throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Position out of range' });
  }
  rows.splice(position - 1, 0, ...rows.splice(from, 1));
  const changes = rows.flatMap((row, index) =>
    row.sortOrder === index + 1 ? [] : [{ id: row.id, order: index + 1 }],
  );
  // Bound the parameter count and update only changed sort orders, not whole entities.
  for (let i = 0; i < changes.length; i += 200) {
    const batch = changes.slice(i, i + 200);
    const params: Record<string, string> = {};
    const cases = batch.map((row, j) => {
      params[`id${j}`] = row.id;
      return `WHEN :id${j} THEN ${row.order}`;
    });
    await manager.createQueryBuilder().update(target)
      .set({ sortOrder: () => `CASE id ${cases.join(' ')} ELSE sortOrder END` })
      .where({ ...scope, id: In(batch.map((row) => row.id)) })
      .setParameters(params)
      .execute();
  }
  return { kind, id, position };
}
