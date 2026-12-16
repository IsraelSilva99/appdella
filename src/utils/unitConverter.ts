/**
 * Sistema de Conversão de Unidades para Ingredientes de Confeitaria
 * 
 * Suporta conversões entre:
 * - Massa: kg, g, mg
 * - Volume: L, ml
 * - Unidades: un (unidades)
 */

export type Unit = 'kg' | 'g' | 'mg' | 'L' | 'ml' | 'un' | 'm' | 'cm';

export interface UnitCategory {
  type: 'mass' | 'volume' | 'unit' | 'length';
  baseUnit: Unit;
  conversions: Record<Unit, number>;
}

const UNIT_ALIASES: Record<string, Unit> = {
  kg: 'kg', kilo: 'kg', kilos: 'kg', quilo: 'kg', quilos: 'kg', quilograma: 'kg', quilogramas: 'kg',
  g: 'g', gr: 'g', grama: 'g', gramas: 'g',
  mg: 'mg', miligrama: 'mg', miligramas: 'mg',
  l: 'L', lt: 'L', lts: 'L', litro: 'L', litros: 'L',
  ml: 'ml', mililitro: 'ml', mililitros: 'ml',
  un: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', pct: 'un', cx: 'un',
  m: 'm', mt: 'm', metro: 'm', metros: 'm',
  cm: 'cm', centimetro: 'cm', centimetros: 'cm', 'centímetro': 'cm', 'centímetros': 'cm',
};

/**
 * Normaliza uma string de unidade (inclusive legadas como "gramas", "KG", "l")
 * para uma unidade canônica. Retorna null se inválida/vazia.
 */
export function normalizeUnit(raw: unknown): Unit | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  return UNIT_ALIASES[cleaned] ?? null;
}

const UNIT_CATEGORIES: Record<string, UnitCategory> = {
  mass: {
    type: 'mass',
    baseUnit: 'g',
    conversions: { kg: 1000, g: 1, mg: 0.001, L: 0, ml: 0, un: 0, m: 0, cm: 0 }
  },
  volume: {
    type: 'volume',
    baseUnit: 'ml',
    conversions: { L: 1000, ml: 1, kg: 0, g: 0, mg: 0, un: 0, m: 0, cm: 0 }
  },
  length: {
    type: 'length',
    baseUnit: 'cm',
    conversions: { m: 100, cm: 1, kg: 0, g: 0, mg: 0, L: 0, ml: 0, un: 0 }
  },
  unit: {
    type: 'unit',
    baseUnit: 'un',
    conversions: { un: 1, kg: 0, g: 0, mg: 0, L: 0, ml: 0, m: 0, cm: 0 }
  }
};

/**
 * Identifica a categoria de uma unidade (massa, volume, comprimento ou unidade)
 */
export function getUnitCategory(unit: Unit): UnitCategory {
  if (['kg', 'g', 'mg'].includes(unit)) {
    return UNIT_CATEGORIES.mass;
  } else if (['L', 'ml'].includes(unit)) {
    return UNIT_CATEGORIES.volume;
  } else if (['m', 'cm'].includes(unit)) {
    return UNIT_CATEGORIES.length;
  } else {
    return UNIT_CATEGORIES.unit;
  }
}

/**
 * Verifica se duas unidades são compatíveis (mesma categoria)
 */
export function areUnitsCompatible(unit1: Unit, unit2: Unit): boolean {
  const cat1 = getUnitCategory(unit1);
  const cat2 = getUnitCategory(unit2);
  return cat1.type === cat2.type;
}

/**
 * Converte uma quantidade de uma unidade para outra
 * 
 * @param value - Valor a ser convertido
 * @param fromUnit - Unidade de origem
 * @param toUnit - Unidade de destino
 * @returns Valor convertido ou null se as unidades forem incompatíveis
 * 
 * @example
 * convertUnit(1, 'kg', 'g') // 1000
 * convertUnit(500, 'ml', 'L') // 0.5
 * convertUnit(1, 'kg', 'L') // null (incompatível)
 */
export function convertUnit(value: number, fromUnit: Unit | string, toUnit: Unit | string): number | null {
  const normFrom = normalizeUnit(fromUnit);
  const normTo = normalizeUnit(toUnit);
  if (!normFrom || !normTo) return null;

  // Se as unidades são as mesmas, retorna o valor original
  if (normFrom === normTo) {
    return value;
  }

  // Verifica compatibilidade
  if (!areUnitsCompatible(normFrom, normTo)) {
    return null;
  }

  const category = getUnitCategory(normFrom);
  
  // Converte para a unidade base
  const baseValue = value * category.conversions[normFrom];
  
  // Converte da unidade base para a unidade destino
  const result = baseValue / category.conversions[normTo];
  
  return result;
}

/**
 * Normaliza uma quantidade para a unidade base da sua categoria
 * 
 * @example
 * normalizeToBase(1, 'kg') // { value: 1000, unit: 'g' }
 * normalizeToBase(2, 'L') // { value: 2000, unit: 'ml' }
 */
export function normalizeToBase(value: number, unit: Unit): { value: number; unit: Unit } {
  const category = getUnitCategory(unit);
  const baseValue = value * category.conversions[unit];
  
  return {
    value: baseValue,
    unit: category.baseUnit
  };
}

/**
 * Formata uma quantidade com sua unidade
 * 
 * @example
 * formatQuantity(1500, 'g') // "1.5 kg"
 * formatQuantity(0.5, 'L') // "500 ml"
 */
export function formatQuantity(value: number, unit: Unit, precision: number = 2): string {
  // Para valores grandes em unidades pequenas, converte automaticamente
  let displayValue = value;
  let displayUnit = unit;

  if (unit === 'g' && value >= 1000) {
    displayValue = value / 1000;
    displayUnit = 'kg';
  } else if (unit === 'ml' && value >= 1000) {
    displayValue = value / 1000;
    displayUnit = 'L';
  } else if (unit === 'mg' && value >= 1000) {
    displayValue = value / 1000;
    displayUnit = 'g';
  }

  return `${displayValue.toFixed(precision)} ${displayUnit}`;
}

/**
 * Calcula o custo de uma quantidade de ingrediente
 * com base no preço unitário em uma unidade diferente
 * 
 * @param quantity - Quantidade necessária
 * @param quantityUnit - Unidade da quantidade
 * @param pricePerUnit - Preço por unidade
 * @param priceUnit - Unidade do preço
 * 
 * @example
 * // Preço: R$ 5.00/kg, Preciso de: 500g
 * calculateCost(500, 'g', 5.00, 'kg') // 2.50
 */
export function calculateCost(
  quantity: number,
  quantityUnit: Unit,
  pricePerUnit: number,
  priceUnit: Unit
): number | null {
  // Converte a quantidade para a mesma unidade do preço
  const convertedQuantity = convertUnit(quantity, quantityUnit, priceUnit);
  
  if (convertedQuantity === null) {
    return null; // Unidades incompatíveis
  }
  
  return convertedQuantity * pricePerUnit;
}

/**
 * Lista todas as unidades disponíveis
 */
export const AVAILABLE_UNITS: Unit[] = ['kg', 'g', 'mg', 'L', 'ml', 'un', 'm', 'cm'];

/**
 * Descrições amigáveis das unidades
 */
export const UNIT_LABELS: Record<Unit, string> = {
  kg: 'Quilograma',
  g: 'Grama',
  mg: 'Miligrama',
  L: 'Litro',
  ml: 'Mililitro',
  un: 'Unidade',
  m: 'Metro',
  cm: 'Centímetro'
};
