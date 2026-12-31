from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1] / 'exercises' / 'resource-budget'
FILES = ('README.md', 'package.json', 'budget.ts', 'cli.ts', 'checks.ts', 'types.ts', 'scenarios.ts', 'simulator.ts', 'policy.ts')


def bundle(reference):
    payload = BytesIO()
    entries = {}
    for name in FILES + (('NOTES.md',) if reference else ()):
        source = 'reference.ts' if reference and name == 'policy.ts' else name
        entries['Harness-Resource-Budget/' + name] = (ROOT / source).read_text(encoding='utf-8').encode('utf-8')
    with ZipFile(payload, 'w') as archive:
        for name, data in entries.items():
            entry = ZipInfo(name, date_time=(2026, 12, 30, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    with ZipFile(BytesIO(payload.getvalue())) as archive:
        if archive.namelist() != list(entries) or any(archive.read(k) != v for k, v in entries.items()):
            raise ValueError('归档回读失败')
    return payload.getvalue()


def main(args):
    if len(args) != 1:
        print('用法 · python -B scripts/pack-resource-budget.py 新目录', file=sys.stderr)
        return 2
    folder = Path(args[0])
    archives = {key: bundle(key == 'Reference') for key in ('Starter', 'Reference')}
    folder.mkdir(parents=True, exist_ok=False)
    for kind, data in archives.items():
        path = folder / ('Harness-Resource-Budget-' + kind + '.zip')
        with path.open('xb') as stream:
            stream.write(data)
        if path.read_bytes() != data:
            raise OSError('归档落盘不一致')
        print(path.name, sha256(data).hexdigest())
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
