import { Action, TradeDetails } from '../../../../../types';

export const toggleActionType = (
    index: number,
    tradeDetails: TradeDetails,
    setTradeDetails: (details: TradeDetails) => void,
    currentAction: Action | null,
    setCurrentAction: (action: Action | null) => void
) => {
    const updatedActions = [...tradeDetails.actions];
    const currentType = updatedActions[index].type;
    const newType = currentType === 'BUY' ? 'SELL' : 'BUY';
    updatedActions[index] = {
        ...updatedActions[index],
        type: newType
    };

    setTradeDetails(prev => ({
        ...prev,
        actions: updatedActions
    }));

    // Update currentAction if this is the action being toggled
    if (currentAction && index === tradeDetails.actions.length - 1) {
        setCurrentAction({
            ...currentAction,
            type: newType
        });
    }
};

export const addAction = (
    type: 'BUY' | 'SELL',
    tradeDetails: TradeDetails,
    setTradeDetails: (details: TradeDetails) => void,
    setCurrentAction: (action: Action | null) => void
) => {
    const newAction = {
        type,
        date: new Date(),
        shares: '',
        price: '',
    };
    setTradeDetails({
        ...tradeDetails,
        actions: [...tradeDetails.actions, newAction]
    });
    setCurrentAction(newAction);
};

export const removeAction = (
    index: number,
    tradeDetails: TradeDetails,
    setTradeDetails: (details: TradeDetails) => void,
    setCurrentAction: (action: Action | null) => void
) => {
    const updatedActions = [...tradeDetails.actions];
    updatedActions.splice(index, 1);
    setTradeDetails({ ...tradeDetails, actions: updatedActions });
    setCurrentAction(null);
};

export const handleActionChange = (
    index: number,
    field: keyof Action,
    value: any,
    tradeDetails: TradeDetails,
    setTradeDetails: (details: TradeDetails) => void,
    setCurrentAction: (action: Action | null) => void,
    setReferenceDateTime?: (date: Date) => void
) => {
    // Update the actions array
    const updatedActions = [...tradeDetails.actions];
    const action = { ...updatedActions[index] };

    if (field === 'date') {
        action[field] = new Date(value);
        setReferenceDateTime?.(action.date);  // Always update reference time when any date changes
    } else {
        action[field] = value;
    }

    updatedActions[index] = action;
    setTradeDetails({ ...tradeDetails, actions: updatedActions });

    // Also update currentAction if this is the last action
    if (index === tradeDetails.actions.length - 1) {
        setCurrentAction(action);
    }
};
