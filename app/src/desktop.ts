/** True in the Windows app, which has its own window in place of a browser. */
export const isDesktop = navigator.userAgent.includes('Electron/');
