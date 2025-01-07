// Utility functions for formatting
export const formatPrice = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return '$0.00';
    return `$${value.toFixed(2)}`;
};

export const formatR = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return 'R 0.00';
    return `R ${value.toFixed(2)}`;
};

export const formatPercentage = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return '0.00%';
    return `${(value * 100).toFixed(2)}%`;
};
