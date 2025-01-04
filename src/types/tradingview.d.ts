declare interface TradingViewWidget {
    chart: () => {
        setVisibleRange: (range: { from: number; to: number }) => void;
    };
    onChartReady: (callback: () => void) => void;
}

declare interface TradingViewStatic {
    widget: new (config: {
        container_id: string;
        symbol: string;
        interval: string;
        timezone: string;
        theme: string;
        style: string;
        locale: string;
        toolbar_bg: string;
        enable_publishing: boolean;
        hide_side_toolbar: boolean;
        allow_symbol_change: boolean;
        save_image: boolean;
        height: string;
        width: string;
    }) => TradingViewWidget;
}

declare const TradingView: TradingViewStatic;
