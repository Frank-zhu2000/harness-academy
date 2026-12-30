from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
EXERCISES = ROOT / 'exercises'
EVALUATION = (
    'README.md', 'package.json', 'eval-cli.ts', 'evaluation.ts', 'versions.ts',
    'gate-contract.ts', 'gate.ts', 'acceptance.ts', 'coverage.ts',
)
FIXTURES = ('package.json', 'engine.ts', 'lab.ts', 'types.ts', 'policy.ts', 'reference.ts')


def bundle(reference):
    payload = BytesIO()
    with ZipFile(payload, 'w') as archive:
        groups = {'evaluation': EVALUATION + (('reflection.md',) if reference else ()), 'fault-lab': FIXTURES}
        for folder, names in groups.items():
            for name in names:
                source = 'reference-gate.ts' if folder == 'evaluation' and name == 'gate.ts' and reference else name
                data = (EXERCISES / folder / source).read_text(encoding='utf-8').encode('utf-8')
                info = ZipInfo('Harness-Evaluation/' + folder + '/' + name, date_time=(2026, 12, 30, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
    with ZipFile(BytesIO(payload.getvalue())) as archive:
        if len(set(archive.namelist())) != (16 if reference else 15) or archive.testzip() is not None:
            raise ValueError('归档回读失败')
    return payload.getvalue()


def main(args):
    if len(args) != 1:
        print('用法 · python -B scripts/pack-evaluation.py 新目录', file=sys.stderr)
        return 2
    path = Path(args[0])
    archives = {key: bundle(key == 'Reference') for key in ('Starter', 'Reference')}
    path.mkdir(parents=True, exist_ok=False)
    for name, data in archives.items():
        target = path / ('Harness-Evaluation-' + name + '.zip')
        with target.open('xb') as stream:
            stream.write(data)
        if target.read_bytes() != data:
            raise OSError('压缩包落盘不一致')
        print(target.name, sha256(data).hexdigest())
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
