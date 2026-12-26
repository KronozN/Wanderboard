/** Returns a copy with the item at `index` moved by `offset`, or the same list if it would leave the ends. */
export function moveItem<T>(list: T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (index < 0 || target < 0 || target >= list.length) return list;
  const moved = [...list];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}

export const sumBy = <T>(list: T[], value: (item: T) => number): number =>
  list.reduce((total, item) => total + value(item), 0);
