export function onlineOrderPagination(input: any) {
  const integer = (value: any, fallback: number) => Number.isSafeInteger(Number(value)) ? Number(value) : fallback;
  const limit = Math.max(1, Math.min(100, integer(input.limit ?? 50, 50)));
  const page = Math.max(1, Math.min(Math.floor(Number.MAX_SAFE_INTEGER / 100), integer(input.page ?? 1, 1)));
  return { page, limit, offset: (page - 1) * limit };
}
