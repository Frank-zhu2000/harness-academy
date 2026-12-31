from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
FILES = ('README.md','package.json','types.ts','policy.ts','policy.test.ts','simulation.test.ts','cli.test.ts','simulator.ts','retry.ts')

def bundle(reference: bool) -> bytes:
    names = {name: (ROOT / ('reference.ts' if reference and name == 'policy.ts' else name)).read_text(encoding='utf-8').encode('utf-8') for name in FILES}
    if reference:
        names['NOTES.md']=(ROOT/'NOTES.md').read_text(encoding='utf-8').encode('utf-8')
    payload=BytesIO()
    with ZipFile(payload,'w') as archive:
        for name,content in sorted(names.items()):
            entry=ZipInfo('Harness-Retry-Idempotency/'+name,(2026,12,31,0,0,0))
            entry.create_system=3
            entry.external_attr=0o100644 << 16
            archive.writestr(entry,content)
    with ZipFile(BytesIO(payload.getvalue())) as archive:
        expected=['Harness-Retry-Idempotency/'+name for name in sorted(names)]
        if archive.testzip() or archive.namelist()!=expected or any(archive.read(name)!=content for name,content in zip(expected,[names[n] for n in sorted(names)],strict=True)):
            raise ValueError('归档校验失败')
    return payload.getvalue()

def main(args):
    if len(args)!=1:
        print('用法 · python -B pack-retry-idempotency.py 新目录',file=sys.stderr)
        return 2
    folder=Path(args[0])
    payloads={name:bundle(name=='Reference') for name in ('Starter','Reference')}
    folder.mkdir(parents=True,exist_ok=False)
    for name,payload in payloads.items():
        file=folder/('Harness-Retry-Idempotency-'+name+'.zip')
        with file.open('xb') as output: output.write(payload)
        if file.read_bytes()!=payload: raise OSError('写入校验失败')
        print(file.name,sha256(payload).hexdigest(),len(payload))
    return 0

if __name__=='__main__': sys.exit(main(sys.argv[1:]))
