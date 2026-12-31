"""Starts the converter in the Windows app: favor-converter.exe <port>."""

import ctypes
import os
import sys
import threading

import uvicorn

import converter


def stop_with_app() -> None:
    # The app holds the other end. It closes even when the app crashes.
    sys.stdin.buffer.read()
    if converter.converting and converter.converting.poll() is None:
        converter.stop_with_children(converter.converting)
    os._exit(0)


if __name__ == "__main__":
    # LibreOffice must load its own libraries, not the ones packed beside this program.
    ctypes.windll.kernel32.SetDllDirectoryW(None)
    threading.Thread(target=stop_with_app, daemon=True).start()
    uvicorn.run(converter.app, host="127.0.0.1", port=int(sys.argv[1]), log_level="warning")
