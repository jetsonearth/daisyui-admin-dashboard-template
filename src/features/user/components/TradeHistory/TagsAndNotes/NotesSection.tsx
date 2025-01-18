import React from 'react';

interface NotesSectionProps {
    title: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    category?: 'entry' | 'market' | 'management' | 'mistake' | 'strength';
}

export const NotesSection: React.FC<NotesSectionProps> = ({
    title,
    value,
    onChange,
    placeholder,
    category
}) => {
    // Helper function to get category-specific guidance
    const getCategoryGuidance = () => {
        switch (category) {
            case 'entry':
                return {
                    keyPoints: [
                        'Document your pre-trade analysis',
                        'Note market structure and key levels',
                        'Record your risk:reward calculation',
                        'Identify the specific trade setup/pattern'
                    ],
                    tips: [
                        'Be specific about price levels and indicators used',
                        'Document your trade thesis clearly',
                        'Note any divergences or confluences'
                    ],
                    questions: [
                        'What made this a high-probability setup?',
                        'How did you validate your entry?',
                        'What timeframes did you analyze?'
                    ]
                };
            case 'market':
                return {
                    keyPoints: [
                        'Overall market trend and sentiment',
                        'Key economic events or news',
                        'Sector and industry performance',
                        'Related markets behavior'
                    ],
                    tips: [
                        'Consider multiple timeframe analysis',
                        'Note any unusual market conditions',
                        'Document correlations with other assets'
                    ],
                    questions: [
                        'How did market conditions affect your trade?',
                        'Were there any major news events?',
                        'What was the sector trend?'
                    ]
                };
            case 'management':
                return {
                    keyPoints: [
                        'Position sizing and risk management',
                        'Trade adjustments and reasoning',
                        'Exit strategy execution',
                        'Scaling decisions'
                    ],
                    tips: [
                        'Document each adjustment with reasoning',
                        'Track emotional state during management',
                        'Note market changes that influenced decisions'
                    ],
                    questions: [
                        'How did you manage your risk?',
                        'Why did you make each adjustment?',
                        'Was your exit plan followed?'
                    ]
                };
            case 'mistake':
                return {
                    keyPoints: [
                        'Identify specific errors',
                        'Trading plan violations',
                        'Risk management mistakes',
                        'Emotional trading decisions'
                    ],
                    tips: [
                        'Be honest and objective',
                        'Focus on actionable improvements',
                        'Look for patterns in mistakes'
                    ],
                    questions: [
                        'What would you do differently?',
                        'Were there warning signs?',
                        'How can you prevent this in future?'
                    ]
                };
            case 'strength':
                return {
                    keyPoints: [
                        'Successful decisions made',
                        'Effective risk management',
                        'Good emotional control',
                        'Proper trade execution'
                    ],
                    tips: [
                        'Identify repeatable successful actions',
                        'Note what worked in your process',
                        'Document positive habits'
                    ],
                    questions: [
                        'What did you execute well?',
                        'How can you repeat this success?',
                        'What strengths did you demonstrate?'
                    ]
                };
            default:
                return null;
        }
    };

    const guidance = getCategoryGuidance();

    return (
        <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">{title}</h3>
                <div className="text-sm text-base-content/70">
                    {value.length} characters
                </div>
            </div>

            {guidance && (
                <div className="grid grid-cols-3 gap-4 mb-4">
                    <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
                        <h4 className="font-semibold mb-2 text-primary">Key Points to Cover</h4>
                        <ul className="list-disc list-inside space-y-1 text-sm">
                            {guidance.keyPoints.map((point, index) => (
                                <li key={index} className="text-base-content/80">{point}</li>
                            ))}
                        </ul>
                    </div>
                    <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
                        <h4 className="font-semibold mb-2 text-primary">Tips</h4>
                        <ul className="list-disc list-inside space-y-1 text-sm">
                            {guidance.tips.map((tip, index) => (
                                <li key={index} className="text-base-content/80">{tip}</li>
                            ))}
                        </ul>
                    </div>
                    <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
                        <h4 className="font-semibold mb-2 text-primary">Questions to Consider</h4>
                        <ul className="list-disc list-inside space-y-1 text-sm">
                            {guidance.questions.map((question, index) => (
                                <li key={index} className="text-base-content/80">{question}</li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}

            <textarea
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="textarea textarea-bordered w-full h-32"
            />
        </div>
    );
};
