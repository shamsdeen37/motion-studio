const nav = typeof navigator !== 'undefined' ? navigator : {};
/** iPhone / iPad. iPadOS reports itself as a Mac, so touch support is checked too. */
export const isIOS = /iP(hone|ad|od)/.test(nav.userAgent ?? '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
export const isPhone = isIOS || /Android/i.test(nav.userAgent ?? '');
