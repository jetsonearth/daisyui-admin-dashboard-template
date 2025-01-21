import React, { useState, useEffect } from 'react'
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import TitleCard from '../../components/Cards/TitleCard'
import { userSettingsService } from '../../services/userSettingsService';
import moment from 'moment-timezone';
import { capitalService } from '../../services/capitalService';

function Profile(){
    // Account Settings
    const [currentBalance, setCurrentBalance] = useState(0);
    const [startingCash, setStartingCash] = useState(0);
    const [transferAmount, setTransferAmount] = useState('');
    const [transferType, setTransferType] = useState('deposit');
    const [lastTransfer, setLastTransfer] = useState(null);
    const [timezone, setTimezone] = useState('');
    const [timezones, setTimezones] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadingText, setLoadingText] = useState('Loading user settings...');

    // Load timezones on component mount
    useEffect(() => {
        setTimezones(moment.tz.names());
    }, []);

    // Fetch user settings on component mount
    useEffect(() => {
        const fetchUserSettings = async () => {
            console.log('Starting to fetch user settings...');
            try {                
                setLoadingText('Loading user settings...');
                console.time('userSettings');
                const settings = await userSettingsService.getUserSettings();
                console.timeEnd('userSettings');
                
                setLoadingText('Loading capital info...');
                console.time('capitalInfo');
                const { data: capitalData } = await capitalService.getCurrentCapital();
                console.timeEnd('capitalInfo');
                
                console.log('Settings loaded:', settings);
                console.log('Capital data loaded:', capitalData);
                
                // Set balances
                setStartingCash(settings.starting_cash || 0);
                setCurrentBalance(capitalData?.[0]?.capital_amount || settings.starting_cash || 0);
                setTimezone(settings.timezone || moment.tz.guess());
                
                setIsLoading(false);
            } catch (error) {
                console.error('Detailed error loading user settings:', {
                    message: error.message,
                    name: error.name,
                    stack: error.stack
                });
                toast.error('Failed to load user settings');
                setIsLoading(false);
            }
        };

        fetchUserSettings();
    }, []);

    // Handle Fund Transfer
    const handleFundTransfer = async () => {
        try {
            const amount = parseFloat(transferAmount);
            if (isNaN(amount) || amount <= 0) {
                toast.error('Please enter a valid amount');
                return;
            }

            if (transferType === 'withdraw' && amount > currentBalance) {
                toast.error('Insufficient funds');
                return;
            }

            setIsLoading(true);
            setLoadingText(`Processing ${transferType}...`);

            // Update starting cash in user settings
            const newStartingCash = transferType === 'deposit' ? 
                startingCash + amount : 
                startingCash - amount;
            await userSettingsService.updateStartingCash(newStartingCash);

            // Handle capital change and recalculate history
            await capitalService.handleCapitalChange(amount, transferType);

            // Fetch updated capital info
            const { data: capitalData } = await capitalService.getCurrentCapital();
            
            // Update local state
            setStartingCash(newStartingCash);
            setCurrentBalance(capitalData?.[0]?.capital_amount || newStartingCash);
            setLastTransfer({
                amount,
                type: transferType,
                date: new Date().toLocaleString()
            });

            // Reset transfer amount
            setTransferAmount('');
            
            toast.success(`Successfully ${transferType}ed $${amount}`);
        } catch (error) {
            console.error('Failed to transfer funds:', error);
            toast.error('Failed to process transfer');
        } finally {
            setIsLoading(false);
            setLoadingText('');
        }
    };

    // Handle Timezone Update
    const handleTimezoneChange = async (newTimezone) => {
        try {
            await userSettingsService.updateUserSettings({
                timezone: newTimezone
            });
            setTimezone(newTimezone);
            toast.success('Timezone updated successfully');
        } catch (error) {
            console.error('Failed to update timezone:', error);
            toast.error('Failed to update timezone');
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen">
                <div className="loading loading-spinner loading-lg"></div>
                <div className="mt-4">{loadingText}</div>
            </div>
        );
    }

    return (
        <div>
            <TitleCard title="Account Summary" topMargin="mt-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="stat">
                        <div className="stat-title">Starting Cash</div>
                        <div className="stat-value">${startingCash.toLocaleString()}</div>
                    </div>
                    <div className="stat">
                        <div className="stat-title">Current Balance</div>
                        <div className="stat-value">${currentBalance.toLocaleString()}</div>
                        <div className="stat-desc">
                            {currentBalance > startingCash ? 
                                <span className="text-success">+${(currentBalance - startingCash).toLocaleString()}</span> :
                                currentBalance < startingCash ?
                                <span className="text-error">-${(startingCash - currentBalance).toLocaleString()}</span> :
                                'No change'
                            }
                        </div>
                    </div>
                </div>

                <div className="divider"></div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <h3 className="text-lg font-semibold mb-4">Fund Transfer</h3>
                        <div className="form-control">
                            <label className="label">
                                <span className="label-text">Amount</span>
                            </label>
                            <div className="join">
                                <select 
                                    className="select select-bordered join-item" 
                                    value={transferType}
                                    onChange={(e) => setTransferType(e.target.value)}
                                >
                                    <option value="deposit">Deposit</option>
                                    <option value="withdraw">Withdraw</option>
                                </select>
                                <input 
                                    type="number" 
                                    placeholder="Enter amount" 
                                    className="input input-bordered join-item w-full" 
                                    value={transferAmount}
                                    onChange={(e) => setTransferAmount(e.target.value)}
                                />
                                <button 
                                    className="btn btn-primary join-item"
                                    onClick={handleFundTransfer}
                                >
                                    Transfer
                                </button>
                            </div>
                        </div>
                        {lastTransfer && (
                            <div className="mt-4">
                                <p className="text-sm">
                                    Last transfer: {lastTransfer.type === 'deposit' ? '+' : '-'}${lastTransfer.amount} ({lastTransfer.date})
                                </p>
                            </div>
                        )}
                    </div>

                    <div>
                        <h3 className="text-lg font-semibold mb-4">Timezone Settings</h3>
                        <div className="form-control">
                            <label className="label">
                                <span className="label-text">Select Timezone</span>
                            </label>
                            <select 
                                className="select select-bordered w-full"
                                value={timezone}
                                onChange={(e) => handleTimezoneChange(e.target.value)}
                            >
                                <option value="">Select Timezone</option>
                                {timezones.map((tz) => (
                                    <option key={tz} value={tz}>{tz}</option>
                                ))}
                            </select>
                            <label className="label">
                                <span className="label-text-alt">Current time in selected timezone: {moment().tz(timezone).format('YYYY-MM-DD HH:mm:ss z')}</span>
                            </label>
                        </div>
                    </div>
                </div>
            </TitleCard>
            <ToastContainer />
        </div>
    );
}

export default Profile;