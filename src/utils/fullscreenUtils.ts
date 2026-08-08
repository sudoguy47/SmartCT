export const checkIsFullscreen = (): boolean => {
  const doc = document as any;
  return !!(
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.webkitCurrentFullScreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    doc.webkitIsFullScreen
  );
};

export const requestFullscreenMode = async (): Promise<boolean> => {
  try {
    if (checkIsFullscreen()) return true;

    const elem = document.documentElement as any;
    if (elem.requestFullscreen) {
      await elem.requestFullscreen();
    } else if (elem.webkitRequestFullscreen) {
      await elem.webkitRequestFullscreen();
    } else if (elem.webkitRequestFullScreen) {
      await elem.webkitRequestFullScreen();
    } else if (elem.mozRequestFullScreen) {
      await elem.mozRequestFullScreen();
    } else if (elem.msRequestFullscreen) {
      await elem.msRequestFullscreen();
    }
    return true;
  } catch (err) {
    console.warn('Fullscreen request failed or was denied:', err);
    return false;
  }
};

export const exitFullscreenMode = async (): Promise<boolean> => {
  try {
    const doc = document as any;
    if (!checkIsFullscreen()) return true;
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    } else if (doc.webkitCancelFullScreen) {
      await doc.webkitCancelFullScreen();
    } else if (doc.mozCancelFullScreen) {
      await doc.mozCancelFullScreen();
    } else if (doc.msExitFullscreen) {
      await doc.msExitFullscreen();
    }
    return true;
  } catch (err) {
    console.warn('Exit fullscreen failed:', err);
    return false;
  }
};
