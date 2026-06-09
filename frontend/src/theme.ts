export const theme = {
  surface: '#121212',
  onSurface: '#F3F4F6',
  surfaceSecondary: '#1C1C1E',
  onSurfaceSecondary: '#A1A1AA',
  surfaceTertiary: '#27272A',
  onSurfaceTertiary: '#D4D4D8',
  brand: '#059669',
  brandPrimary: '#10B981',
  onBrandPrimary: '#022C22',
  brandSecondary: '#34D399',
  brandTertiary: '#064E3B',
  onBrandTertiary: '#6EE7B7',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#6B7280',
  border: '#27272A',
  borderStrong: '#3F3F46',
  divider: '#27272A',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 12, lg: 20, pill: 999 };
export const fs = { sm: 12, base: 14, lg: 16, xl: 20, xxl: 24, hero: 34 };

export const formatCurrency = (n: number, currency = 'USD') => {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0);
  } catch {
    return `$${(n || 0).toFixed(2)}`;
  }
};
