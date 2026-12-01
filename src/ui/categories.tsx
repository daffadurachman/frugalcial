import React from 'react';
import { Bike, Coffee, Package, Receipt, Utensils } from 'lucide-react-native';
import type { TransactionCategory } from '../domain/types';

export type CategoryIconName = 'Coffee' | 'Utensils' | 'Bike' | 'Receipt' | 'Package';

export interface CategoryMeta {
  readonly id: TransactionCategory;
  readonly label: string;
  readonly iconName: CategoryIconName;
}

export const CATEGORY_LIST: readonly CategoryMeta[] = [
  { id: 'jajan', label: 'Jajan', iconName: 'Coffee' },
  { id: 'makan', label: 'Makan', iconName: 'Utensils' },
  { id: 'transport', label: 'Transport', iconName: 'Bike' },
  { id: 'tagihan', label: 'Tagihan', iconName: 'Receipt' },
  { id: 'lainnya', label: 'Lainnya', iconName: 'Package' },
] as const;

const CATEGORY_MAP: Record<TransactionCategory, CategoryMeta> = {
  jajan: CATEGORY_LIST[0]!,
  makan: CATEGORY_LIST[1]!,
  transport: CATEGORY_LIST[2]!,
  tagihan: CATEGORY_LIST[3]!,
  lainnya: CATEGORY_LIST[4]!,
};

export function getCategoryMeta(category: TransactionCategory): CategoryMeta {
  return CATEGORY_MAP[category] ?? CATEGORY_MAP.lainnya;
}

export interface CategoryIconProps {
  readonly category: TransactionCategory;
  readonly size?: number;
  readonly color: string;
  readonly strokeWidth?: number;
}

export function CategoryIcon({
  category,
  size = 18,
  color,
  strokeWidth = 1.9,
}: CategoryIconProps) {
  switch (getCategoryMeta(category).iconName) {
    case 'Coffee':
      return <Coffee size={size} color={color} strokeWidth={strokeWidth} />;
    case 'Utensils':
      return <Utensils size={size} color={color} strokeWidth={strokeWidth} />;
    case 'Bike':
      return <Bike size={size} color={color} strokeWidth={strokeWidth} />;
    case 'Receipt':
      return <Receipt size={size} color={color} strokeWidth={strokeWidth} />;
    case 'Package':
      return <Package size={size} color={color} strokeWidth={strokeWidth} />;
  }
}
