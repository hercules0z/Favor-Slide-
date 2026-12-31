"""Starts the converter in the Windows program: favor-converter.exe <port>."""

import ctypes
import sys

import uvicorn

from converter import app

if __name__ == "__main__":
    # LibreOffice must load its own libraries, not the ones packed beside this program.
    ctypes.windll.kernel32.SetDllDirectoryW(None)
    uvicorn.run(app, host="127.0.0.1", port=int(sys.argv[1]), log_level="warning")
