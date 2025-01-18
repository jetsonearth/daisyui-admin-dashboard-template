import { toast, ToastOptions } from 'react-toastify';

// Common toast configuration
const defaultOptions: ToastOptions = {
    position: "top-right",
    autoClose: 3000,
    hideProgressBar: false,
    closeOnClick: true,
    pauseOnHover: true,
    draggable: true,
};

// Success toast styles
const successStyle = {
    style: { background: '#DCFCE7', color: '#166534' },
    icon: '✅'
};

// Error toast styles
const errorStyle = {
    style: { background: '#FEE2E2', color: '#991B1B' },
    icon: '❌'
};

// Warning toast styles
const warningStyle = {
    style: { background: '#FEF3C7', color: '#92400E' },
    icon: '⚠️'
};

// Info toast styles
const infoStyle = {
    style: { background: '#DBEAFE', color: '#1E40AF' },
    icon: 'ℹ️'
};

// Trade-specific notifications
export const tradeNotifications = {
    tradePlaced: (ticker: string, price: number) => 
        toast.success(`Trade opened: ${ticker} @ $${price}`, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    tradePlanned: (ticker: string, price: number) =>
        toast.success(`Trade planned: ${ticker} @ $${price}`, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    tradeDeleted: (ticker: string) =>
        toast.success(`Trade deleted: ${ticker}`, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    addedToWatchlist: (ticker: string, price: number) =>
        toast.success(`Added ${ticker} to watchlist @ $${price}`, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    tradeExecuted: (ticker: string) =>
        toast.success(`Trade executed: ${ticker}`, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    tradeClosed: (ticker: string, pnl: number) =>
        toast.success(`Trade closed: ${ticker} (P&L: ${pnl > 0 ? '+' : ''}${pnl.toFixed(2)}%)`, {
            ...defaultOptions,
            ...successStyle,
        }),
};

// Generic notifications
export const showToast = {
    success: (message: string) => 
        toast.success(message, {
            ...defaultOptions,
            ...successStyle,
        }),
    
    error: (message: string) =>
        toast.error(message, {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    warning: (message: string) =>
        toast.warning(message, {
            ...defaultOptions,
            ...warningStyle,
        }),
    
    info: (message: string) =>
        toast.info(message, {
            ...defaultOptions,
            ...infoStyle,
        }),
};

// Authentication notifications
export const authNotifications = {
    loginRequired: () =>
        toast.error('Please log in to continue', {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    loginSuccess: () =>
        toast.success('Successfully logged in', {
            ...defaultOptions,
            ...successStyle,
        }),
    
    loginError: () =>
        toast.error('Login failed. Please try again', {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    sessionExpired: () =>
        toast.warning('Your session has expired. Please log in again', {
            ...defaultOptions,
            ...warningStyle,
        }),
};

// Error notifications
export const errorNotifications = {
    fetchError: (resource: string) =>
        toast.error(`Failed to fetch ${resource}`, {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    submitError: (resource: string) =>
        toast.error(`Failed to submit ${resource}`, {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    deleteError: (resource: string) =>
        toast.error(`Failed to delete ${resource}`, {
            ...defaultOptions,
            ...errorStyle,
        }),
    
    validationError: (message: string) =>
        toast.error(message, {
            ...defaultOptions,
            ...errorStyle,
        }),
};
