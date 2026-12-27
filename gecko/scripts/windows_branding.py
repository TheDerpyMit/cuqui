"""Apply Cuqui resources to the Windows launcher shipped by Gecko artifact builds."""

import ctypes as ct
import os
import shutil
import subprocess
import struct
import tempfile
import zipfile
from ctypes import wintypes as wt
from pathlib import Path

kernel = ct.WinDLL("kernel32", use_last_error=True)


def checked(result, function, args):
    if not result:
        raise ct.WinError(ct.get_last_error())
    return result


def api(name, result, *args):
    function = getattr(kernel, name)
    function.argtypes = args
    function.restype = result
    function.errcheck = checked
    return function


begin = api("BeginUpdateResourceW", wt.HANDLE, wt.LPCWSTR, wt.BOOL)
update = api("UpdateResourceW", wt.BOOL, wt.HANDLE, wt.LPVOID, wt.LPVOID,
             wt.WORD, wt.LPVOID, wt.DWORD)
end = api("EndUpdateResourceW", wt.BOOL, wt.HANDLE, wt.BOOL)
load = api("LoadLibraryExW", wt.HANDLE, wt.LPCWSTR, wt.HANDLE, wt.DWORD)
free = api("FreeLibrary", wt.BOOL, wt.HANDLE)
find = api("FindResourceW", wt.HANDLE, wt.HANDLE, wt.LPVOID, wt.LPVOID)
size = api("SizeofResource", wt.DWORD, wt.HANDLE, wt.HANDLE)
resource = api("LoadResource", wt.HANDLE, wt.HANDLE, wt.HANDLE)
lock = api("LockResource", wt.LPVOID, wt.HANDLE)
callback = ct.WINFUNCTYPE(wt.BOOL, wt.HANDLE, wt.LPVOID, wt.LPVOID, wt.WORD, ct.c_ssize_t)
languages = api("EnumResourceLanguagesW", wt.BOOL, wt.HANDLE, wt.LPVOID,
                wt.LPVOID, callback, ct.c_ssize_t)


def read_resource(module, kind, number):
    item = find(module, number, kind)
    return ct.string_at(lock(resource(module, item)), size(module, item))


def align(n):
    return (n + 3) & ~3


def version_block(data, start=0):
    """Repack each DWORD-aligned VERSIONINFO block, preserving versions and legal notices."""
    length, count, text = struct.unpack_from("<HHH", data, start)
    stop = start + length
    if length < 8 or stop > len(data):
        raise ValueError("Invalid Windows version resource")
    pos = start + 6
    while data[pos:pos + 2] != b"\0\0":
        pos += 2
        if pos >= stop:
            raise ValueError("Invalid version key")
    key = data[start + 6:pos].decode("utf-16le")
    value_start = align(pos + 2)
    value_end = value_start + count * (2 if text else 1)
    value = data[value_start:value_end]
    names = {
        "ProductName": "Cuqui Browser", "FileDescription": "Cuqui Browser",
        "OriginalFilename": "cuqui.exe", "InternalName": "cuqui",
        "CompanyName": "Cuqui",
    }
    if key in names:
        value = (names[key] + "\0").encode("utf-16le")
        count = len(value) // 2
    result = bytearray(data[start:value_start] + value)
    child = align(value_end)
    while child + 6 <= stop:
        block = version_block(data, child)
        result.extend(bytes(align(len(result)) - len(result)))
        result.extend(block)
        child = align(child + struct.unpack_from("<H", data, child)[0])
    struct.pack_into("<HH", result, 0, len(result), count)
    return result


def brand_launcher(exe, icon):
    ico = icon.read_bytes()
    group = bytearray(ico[:6])
    images = {}
    for index in range(struct.unpack_from("<H", ico, 4)[0]):
        offset = 6 + 16 * index
        length, position = struct.unpack_from("<II", ico, offset + 8)
        number = 50000 + index
        images[number] = ico[position:position + length]
        group.extend(ico[offset:offset + 12] + struct.pack("<H", number))

    # Load as data only. Keep the original resource IDs used by Gecko and the shell.
    module = load(str(exe), None, 2)
    changes = {}
    try:
        def record(kind, number, value):
            def add_language(_module, _kind, _number, language, _param):
                changes[kind, number, language] = bytes(value)
                return True
            languages(module, kind, number, callback(add_language), 0)

        record(16, 1, version_block(read_resource(module, 16, 1)))
        for number in (1, 2, 3, 4, 5, 6, 32512):
            record(14, number, group)
        # IDS_STARTMENU_APPNAME (103) is in string table 7, slot 7.
        table = read_resource(module, 6, 7)
        pos = 0
        for _ in range(7):
            pos += 2 + 2 * struct.unpack_from("<H", table, pos)[0]
        after = pos + 2 + 2 * struct.unpack_from("<H", table, pos)[0]
        name = "Cuqui Browser"
        record(6, 7, table[:pos] + struct.pack("<H", len(name)) +
               name.encode("utf-16le") + table[after:])
    finally:
        free(module)

    handle = begin(str(exe), False)
    try:
        for number, image in images.items():
            update(handle, 3, number, 0, image, len(image))
        for (kind, number, language), value in changes.items():
            update(handle, kind, number, language, value, len(value))
    except BaseException:
        end(handle, True)
        raise
    end(handle, False)

    module = load(str(exe), None, 2)
    try:
        if read_resource(module, 14, 1) != group or any(
            read_resource(module, 3, n) != image for n, image in images.items()
        ):
            raise ValueError("Launcher icon verification failed")
        if "Cuqui Browser".encode("utf-16le") not in read_resource(module, 16, 1):
            raise ValueError("Launcher name verification failed")
    finally:
        free(module)


def build_private_launcher(folder, icon):
    """Build Gecko's private launcher with the actual packaged executable name."""
    installer = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft Visual Studio/Installer"
    location = subprocess.check_output([
        str(installer / "vswhere.exe"), "-latest", "-products", "*",
        "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
        "-property", "installationPath",
    ], text=True).strip()
    vcvars = Path(location) / "VC/Auxiliary/Build/vcvars64.bat"
    source = icon.parents[2] / "app/pbproxy/pbproxy.cpp"
    shutil.copyfile(icon, folder / "cuqui.ico")
    shutil.copyfile(source, folder / "pbproxy.cpp")
    (folder / "app.h").write_text('#define MOZ_APP_NAME L"cuqui"\n')
    (folder / "private.rc").write_text('1 ICON "cuqui.ico"\n')
    (folder / "build.cmd").write_text(
        f'@call "{vcvars}" || exit /b 1\n'
        'rc /nologo private.rc || exit /b 1\n'
        'cl /nologo /O2 /EHsc /MT /std:c++17 /DUNICODE /D_UNICODE /FIapp.h '
        'pbproxy.cpp private.res shlwapi.lib user32.lib /Fe:private_browsing.exe '
        '/link /SUBSYSTEM:WINDOWS\n'
    )
    subprocess.run(["cmd.exe", "/d", "/c", "build.cmd"], cwd=folder, check=True)
    return folder / "private_browsing.exe"


def brand_package(package: Path, icon: Path):
    with tempfile.TemporaryDirectory(dir=package.parent) as temporary:
        exe = Path(temporary) / "cuqui.exe"
        output = Path(temporary) / package.name
        with zipfile.ZipFile(package) as source:
            launchers = [
                path for path in source.namelist()
                if path.count("/") <= 1 and Path(path).name.lower() in ("cuqui.exe", "firefox.exe")
            ]
            if len(launchers) != 1:
                raise ValueError("Expected one Windows browser launcher")
            launcher = launchers[0]
            prefix = launcher[:-len(Path(launcher).name)]
            if prefix + "xul.dll" not in source.namelist():
                raise ValueError("Missing Gecko runtime")
            exe.write_bytes(source.read(launcher))
            brand_launcher(exe, icon)
            with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=2) as dest:
                has_purge_marker = False
                for entry in source.infolist():
                    path = entry.filename
                    if path == prefix + "private_browsing.exe":
                        private = build_private_launcher(Path(temporary), icon)
                        dest.write(private, "cuqui/private_browsing.exe")
                        continue
                    if path == launcher:
                        dest.write(exe, "cuqui/cuqui.exe")
                        continue
                    if path.startswith(prefix):
                        path = "cuqui/" + path[len(prefix):]
                    if path.lower() == "cuqui/firefox.visualelementsmanifest.xml":
                        path = "cuqui/cuqui.VisualElementsManifest.xml"
                    if path.lower() == "cuqui/browser/.purgecaches":
                        has_purge_marker = True
                    with source.open(entry) as src, dest.open(path, "w") as target:
                        shutil.copyfileobj(src, target, 1024 * 1024)
                if not has_purge_marker:
                    # Gecko checks <app>/browser/.purgecaches before loading omni.ja
                    # or startupCache, then deletes it on first launch.
                    dest.writestr("cuqui/browser/.purgecaches", b"")
        with zipfile.ZipFile(output) as archive:
            if archive.testzip() or archive.read("cuqui/cuqui.exe") != exe.read_bytes():
                raise ValueError("Invalid Cuqui package")
        output.replace(package)
