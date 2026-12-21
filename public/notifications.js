/**
 * Notification/Toast System
 * Provides styled, non-blocking notifications instead of browser alert()
 */

class NotificationManager {
    constructor() {
        this.container = null;
        this.initContainer();
    }

    initContainer() {
        if (!this.container) {
            this.container = document.createElement('div');
            this.container.id = 'notification-container';
            this.container.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 10000;
                max-width: 400px;
                pointer-events: none;
            `;
            document.body.appendChild(this.container);

            // Add styles
            const style = document.createElement('style');
            style.textContent = `
                .notification {
                    background: white;
                    border-radius: 8px;
                    padding: 16px;
                    margin-bottom: 12px;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    display: flex;
                    align-items: flex-start;
                    gap: 12px;
                    animation: slideIn 0.3s ease-out;
                    pointer-events: auto;
                    border-left: 4px solid;
                }

                @keyframes slideIn {
                    from {
                        transform: translateX(400px);
                        opacity: 0;
                    }
                    to {
                        transform: translateX(0);
                        opacity: 1;
                    }
                }

                @keyframes slideOut {
                    from {
                        transform: translateX(0);
                        opacity: 1;
                    }
                    to {
                        transform: translateX(400px);
                        opacity: 0;
                    }
                }

                .notification.exit {
                    animation: slideOut 0.3s ease-out forwards;
                }

                .notification.success {
                    border-left-color: #10b981;
                    background: #f0fdf4;
                }

                .notification.error {
                    border-left-color: #ef4444;
                    background: #fef2f2;
                }

                .notification.warning {
                    border-left-color: #f59e0b;
                    background: #fffbeb;
                }

                .notification.info {
                    border-left-color: #0b63ff;
                    background: #eff6ff;
                }

                .notification-icon {
                    font-size: 20px;
                    flex-shrink: 0;
                    margin-top: 2px;
                }

                .notification-content {
                    flex: 1;
                }

                .notification-title {
                    font-weight: 600;
                    margin-bottom: 4px;
                    font-size: 14px;
                }

                .notification.success .notification-title { color: #047857; }
                .notification.error .notification-title { color: #dc2626; }
                .notification.warning .notification-title { color: #b45309; }
                .notification.info .notification-title { color: #0b63ff; }

                .notification-message {
                    font-size: 13px;
                    line-height: 1.4;
                }

                .notification.success .notification-message { color: #065f46; }
                .notification.error .notification-message { color: #7f1d1d; }
                .notification.warning .notification-message { color: #78350f; }
                .notification.info .notification-message { color: #1e40af; }

                .notification-close {
                    background: none;
                    border: none;
                    font-size: 18px;
                    cursor: pointer;
                    color: #999;
                    flex-shrink: 0;
                    padding: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .notification-close:hover {
                    color: #333;
                }

                @media (max-width: 640px) {
                    #notification-container {
                        left: 20px !important;
                        right: 20px !important;
                        max-width: calc(100% - 40px) !important;
                    }
                }
            `;
            document.head.appendChild(style);
        }
    }

    show(message, type = 'info', title = null, duration = 5000) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;

        const icons = {
            success: '✓',
            error: '✕',
            warning: '⚠',
            info: 'ℹ'
        };

        const titles = {
            success: title || 'Success',
            error: title || 'Error',
            warning: title || 'Warning',
            info: title || 'Info'
        };

        notification.innerHTML = `
            <div class="notification-icon">${icons[type]}</div>
            <div class="notification-content">
                <div class="notification-title">${titles[type]}</div>
                <div class="notification-message">${message}</div>
            </div>
            <button class="notification-close">✕</button>
        `;

        this.container.appendChild(notification);

        const closeBtn = notification.querySelector('.notification-close');
        closeBtn.addEventListener('click', () => {
            notification.classList.add('exit');
            setTimeout(() => notification.remove(), 300);
        });

        if (duration > 0) {
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.classList.add('exit');
                    setTimeout(() => notification.remove(), 300);
                }
            }, duration);
        }

        return notification;
    }

    success(message, title = null, duration = 5000) {
        return this.show(message, 'success', title, duration);
    }

    error(message, title = null, duration = 5000) {
        return this.show(message, 'error', title, duration);
    }

    warning(message, title = null, duration = 5000) {
        return this.show(message, 'warning', title, duration);
    }

    info(message, title = null, duration = 5000) {
        return this.show(message, 'info', title, duration);
    }
}

// Create global instance
const notify = new NotificationManager();

// Replace native alert with styled notification
window.alert = function(message) {
    notify.warning(message, 'Alert');
};

// Global error handler for unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
    notify.error(event.reason?.message || 'An error occurred', 'Error');
});
