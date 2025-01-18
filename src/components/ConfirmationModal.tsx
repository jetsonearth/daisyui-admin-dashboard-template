import React, { useRef, useEffect } from 'react';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    confirmButtonClass?: string;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = "Confirm",
    cancelText = "Cancel",
    confirmButtonClass = "btn-error"
}) => {
    const modalRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (isOpen) {
            modalRef.current?.showModal();
        } else {
            modalRef.current?.close();
        }
    }, [isOpen]);

    const handleConfirm = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
        modalRef.current?.close();
    };

    const handleCancel = (e?: React.MouseEvent | React.FormEvent) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        onClose();
    };

    // If the dialog is somehow closed without using our buttons (e.g., Escape key)
    const handleDialogClose = () => {
        if (!modalRef.current?.open) {
            onClose();
        }
    };

    return (
        <dialog 
            ref={modalRef} 
            className="modal modal-bottom sm:modal-middle"
            onClose={handleDialogClose}
        >
            <div className="modal-box">
                <h3 className="font-bold text-lg">{title}</h3>
                <p className="py-4">{message}</p>
                <div className="modal-action">
                    <button 
                        type="button"
                        className="btn btn-ghost"
                        onClick={handleCancel}
                    >
                        {cancelText}
                    </button>
                    <button 
                        type="button"
                        className={`btn ${confirmButtonClass}`}
                        onClick={handleConfirm}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
            {/* This form prevents clicks from bubbling through the backdrop */}
            <form method="dialog" className="modal-backdrop" onSubmit={handleCancel}>
                <button type="button">close</button>
            </form>
        </dialog>
    );
};
