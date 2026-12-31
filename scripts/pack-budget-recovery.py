from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

EXERCISES = Path(__file__).resolve().parents[1] / 'exercises'
ROOT = EXERCISES / 'budget-recovery'
FILES = ('README.md', 'package.json', 'types.ts', 'sample.ts', 'recovery.ts', 'policy.ts', 'policy.test.ts', 'cli.test.ts')
BUDGET = ('types.ts', 'reference.ts', 'scenarios.ts', 'simulator.ts')


def bundle(reference):
    data = {}
    for name in FILES:
        source = 'reference.ts' if reference and name == 'policy.ts' else name
        data[name] = (ROOT / source).read_text(encoding='utf-8').replace('../resource-budget/', './budget/').encode()
    if reference:
        data['NOTES.md'] = (ROOT / 'NOTES.md').read_text(encoding='utf-8').encode()
    for name in BUDGET:
        data['budget/' + name] = (EXERCISES / 'resource-budget' / name).read_text(encoding='utf-8').encode()
    payload = BytesIO()
    names = {'Harness-Budget-Recovery/' + name: data[name] for name in sorted(data)}
    with ZipFile(payload, 'w') as archive:
        for name, content in names.items():
            entry = ZipInfo(name, (2026, 12, 31, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, content)
    with ZipFile(BytesIO(payload.getvalue())) as archive:
        if archive.testzip() or archive.namelist() != list(names) or any(archive.read(name) != content for name, content in names.items()):
            raise ValueError('归档回读失败')
    return payload.getvalue()


def main(args):
    if len(args) != 1:
        print('用法 · python -B scripts/pack-budget-recovery.py 新目录', file=sys.stderr)
        return 2
    folder = Path(args[0])
    images = {name: bundle(name == 'Reference') for name in ('Starter', 'Reference')}
    folder.mkdir(parents=True, exist_ok=False)
    for kind, content in images.items():
        path = folder / ('Harness-Budget-Recovery-' + kind + '.zip')
        with path.open('xb') as file:
            file.write(content)
        if path.read_bytes() != content:
            raise OSError('归档落盘不一致')
        print(path.name, sha256(content).hexdigest())
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
