"""维护者从仓库根目录执行 python scripts/pack-handoff.py。课程运行和构建不依赖 Python。"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
EXERCISE = ROOT / 'exercises/shift-handoff'
DESTINATION = ROOT / 'apps/web/public/downloads'
FILES = ['README.md', 'package.json', 'types.ts', 'world.ts', 'harness.ts', 'acceptance.ts', 'demo.ts', 'check.ts']


def archive(reference):
    files = FILES + (['NOTES.md'] if reference else [])
    payload = BytesIO()
    with ZipFile(payload, 'w') as output:
        for name in files:
            source = 'reference.ts' if reference and name == 'harness.ts' else name
            info = ZipInfo('shift-handoff/' + name, date_time=(2026, 12, 29, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            output.writestr(info, (EXERCISE / source).read_text(encoding='utf-8').encode('utf-8'))
    return payload.getvalue()


if __name__ == '__main__':
    for variant in ['Starter', 'Reference']:
        filename = DESTINATION / ('Shift-Handoff-' + variant + '.zip')
        data = archive(variant == 'Reference')
        filename.write_bytes(data)
        print(filename.name, sha256(data).hexdigest())
