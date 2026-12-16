const PRO_PLAN_ERROR_CODES = new Set(['PRO_REQUIRED', 'PLAN_LIMIT_REACHED']);

/**
 * Retorna true SOMENTE quando o backend devolveu HTTP 403 especificamente
 * por restrição de plano/limite PRO (identificado pelo campo `code`).
 */
export function isProPlanError(err: any): boolean {
  const status = err?.response?.status;
  const code = err?.response?.data?.code;
  return status === 403 && typeof code === 'string' && PRO_PLAN_ERROR_CODES.has(code);
}

/**
 * Extrai a mensagem mais útil de um erro de API Axios.
 */
export function getApiError(err: any, fallback = 'Ocorreu um erro inesperado.'): string {
  const data = err?.response?.data;
  if (data) {
    if (typeof data.details === 'string' && data.details.trim()) return data.details;
    if (Array.isArray(data.details) && data.details.length > 0) {
      return data.details.map((d: any) => (typeof d === 'string' ? d : d?.message || '')).filter(Boolean).join(', ') || fallback;
    }
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
  }
  if (typeof err?.message === 'string' && err.message.trim() && err.message !== 'Network Error') {
    return err.message;
  }
  return fallback;
}
