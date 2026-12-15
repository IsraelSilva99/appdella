export function productAvailable(item: { is_available?: boolean | number | string | null }) {
  return item.is_available == null || item.is_available === true || item.is_available === 1 || item.is_available === '1';
}
