declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        expand?: () => void;
        close?: () => void;
        BackButton?: {
          show: () => void;
          hide: () => void;
          onClick: (cb: () => void) => void;
          offClick: (cb: () => void) => void;
        };
      };
    };
  }
}

export function getTelegramInitData() {
  return window.Telegram?.WebApp?.initData;
}

export function initTelegramUi() {
  window.Telegram?.WebApp?.expand?.();
}

export function registerBackButton(handler: () => void) {
  const backButton = window.Telegram?.WebApp?.BackButton;
  if (!backButton) {
    return () => undefined;
  }
  backButton.show();
  backButton.onClick(handler);
  return () => {
    backButton.offClick(handler);
    backButton.hide();
  };
}
