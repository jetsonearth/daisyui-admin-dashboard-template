import React from 'react';
import { ExclamationTriangleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

interface ChartErrorStateProps {
  onRetry: () => void;
  isLoading?: boolean;
}

export const ChartErrorState: React.FC<ChartErrorStateProps> = ({ onRetry, isLoading = false }) => {
  return (
    <div className="flex flex-col items-center justify-center h-full space-y-4 p-6 text-center">
      <ExclamationTriangleIcon className="h-12 w-12 text-yellow-500" />
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Unable to Load Chart Data
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm">
          We couldn't load the chart data at this moment. This might be due to a temporary connection issue.
        </p>
      </div>
      <button
        onClick={onRetry}
        disabled={isLoading}
        className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <ArrowPathIcon className={`-ml-1 mr-2 h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
        {isLoading ? 'Retrying...' : 'Retry Loading'}
      </button>
    </div>
  );
};
