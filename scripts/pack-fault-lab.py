"""从仓库根目录运行 python -B scripts/pack-fault-lab.py 新目录。仅打包者需要 Python。"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

SOURCE = Path(__file__).resolve().parents[1] / 'exercises' / 'fault-lab'
COMMON = ('README.md', 'prompts.md', 'package.json', 'types.ts', 'policy.ts', 'engine.ts', 'lab.ts', 'lab-cli.ts')


def bundle(reference):
    payload = BytesIO()
    with ZipFile(payload, 'w') as output:
        for name in COMMON + (('NOTES.md',) if reference else ()):
            source = 'reference.ts' if reference and name == 'policy.ts' else name
            info = ZipInfo('fault-lab/' + name, date_time=(2026, 12, 29, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            output.writestr(info, (SOURCE / source).read_text(encoding='utf-8').encode('utf-8'))
    return payload.getvalue()


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('用法 · python -B scripts/pack-fault-lab.py 新目录')
    path = Path(sys.argv[1])
    files = {kind: bundle(kind == 'Reference') for kind in ('Starter', 'Reference')}
    path.mkdir(parents=True, exist_ok=False)
    for kind, data in files.items():
        target = path / ('Fault-Lab-' + kind + '.zip')
        target.write_bytes(data)
        print(target.name, sha256(data).hexdigest())
