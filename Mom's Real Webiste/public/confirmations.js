/**
 * Confirmation Modal System
 * Replaces window.confirm() with a styled modal dialog
 */

class ConfirmationModal {
    constructor() {
        this.modal = null;
        this.initModal();
    }

    initModal() {
        if (!this.modal) {
            this.modal = document.createElement('div');
            this.modal.id = 'confirmation-modal-overlay';
            this.modal.innerHTML = `
                <div class="confirmation-modal">
                    <div class="confirmation-modal-header">
                        <h2 id="confirmation-modal-title">Confirm Action</h2>
                    </div>
                    <div class="confirmation-modal-body">
                        <p id="confirmation-modal-message"></p>
                    </div>
                    <div class="confirmation-modal-footer">
                        <button class="btn btn-secondary" id="confirmation-modal-cancel">Cancel</button>
                        <button class="btn btn-danger" id="confirmation-modal-confirm">Confirm</button>
                    </div>
                </div>
            `;
            document.body.appendChild(this.modal);

            // Add styles
            const style = document.createElement('style');
            style.textContent = `
                #confirmation-modal-overlay {
                    display: none;
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.5);
                    z-index: 9999;
                    justify-content: center;
                    align-items: center;
                }

                #confirmation-modal-overlay.active {
                    display: flex;
                }

                .confirmation-modal {
                    background: white;
                    border-radius: 12px;
                    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
                    max-width: 400px;
                    width: 90%;
                    animation: modalBounce 0.3s ease-out;
                }

                @keyframes modalBounce {
                    from {
                        transform: scale(0.9);
                        opacity: 0;
                    }
                    to {
                        transform: scale(1);
                        opacity: 1;
                    }
                }

                .confirmation-modal-header {
                    padding: 20px;
                    border-bottom: 1px solid #e5e7eb;
                }

                .confirmation-modal-header h2 {
                    margin: 0;
                    font-size: 18px;
                    color: #1f2937;
                }

                .confirmation-modal-body {
                    padding: 20px;
                }

                .confirmation-modal-body p {
                    margin: 0;
                    color: #4b5563;
                    font-size: 14px;
                    line-height: 1.6;
                }

                .confirmation-modal-footer {
                    padding: 16px 20px;
                    border-top: 1px solid #e5e7eb;
                    display: flex;
                    gap: 12px;
                    justify-content: flex-end;
                }

                .btn {
                    padding: 10px 20px;
                    border: none;
                    border-radius: 6px;
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s;
                }

                .btn-secondary {
                    background: #e5e7eb;
                    color: #1f2937;
                }

                .btn-secondary:hover {
                    background: #d1d5db;
                }

                .btn-danger {
                    background: #ef4444;
                    color: white;
                }

                .btn-danger:hover {
                    background: #dc2626;
                }

                .btn:active {
                    transform: scale(0.98);
                }
            `;
            document.head.appendChild(style);
        }
    }

    show(message, title = 'Confirm Action') {
        return new Promise((resolve) => {
            document.getElementById('confirmation-modal-title').textContent = title;
            document.getElementById('confirmation-modal-message').textContent = message;
            this.modal.classList.add('active');

            const confirmBtn = document.getElementById('confirmation-modal-confirm');
            const cancelBtn = document.getElementById('confirmation-modal-cancel');

            const cleanup = () => {
                this.modal.classList.remove('active');
                confirmBtn.removeEventListener('click', onConfirm);
                cancelBtn.removeEventListener('click', onCancel);
            };

            const onConfirm = () => {
                cleanup();
                resolve(true);
            };

            const onCancel = () => {
                cleanup();
                resolve(false);
            };

            confirmBtn.addEventListener('click', onConfirm);
            cancelBtn.addEventListener('click', onCancel);

            // Allow ESC key to cancel
            const onKeyDown = (e) => {
                if (e.key === 'Escape') {
                    cleanup();
                    document.removeEventListener('keydown', onKeyDown);
                    resolve(false);
                }
            };
            document.addEventListener('keydown', onKeyDown);
        });
    }
}

const confirm_modal = new ConfirmationModal();

// Replace native confirm with styled modal
window.confirm = function(message) {
    // This would be async, so we need to handle it differently
    // For now, return the promise-based method
    return confirm_modal.show(message);
};

// Handle form submissions with confirm-form class
document.addEventListener('submit', async function(e) {
    const form = e.target;
    if (form.classList.contains('confirm-form')) {
        e.preventDefault();
        
        const confirmMessage = form.getAttribute('data-confirm') || 'Are you sure?';
        const result = await confirm_modal.show(confirmMessage);
        
        if (result) {
            form.submit();
        }
    }
}, true);
