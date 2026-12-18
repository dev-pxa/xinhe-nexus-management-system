"""Read-only audit of the published evidence. Raw runs are optional and stay local."""
import argparse
import csv
import html
import json
import re
import struct
import zlib
from collections import Counter
from decimal import Decimal
from pathlib import Path

HOME = Path(__file__).resolve().parent


def load(name):
    return json.loads((HOME / name).read_text(encoding="utf-8"))


def rows(path):
    with path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def check(ok, label):
    if not ok:
        raise ValueError(label)


def png(path):
    with path.open('rb') as f:
        check(f.read(8) == b'\x89PNG\r\n\x1a\n', path)
        size = None
        while True:
            length, kind = struct.unpack('>I4s', f.read(8))
            data = f.read(length)
            check(zlib.crc32(kind + data) == int.from_bytes(f.read(4), 'big'), path)
            if kind == b'IHDR':
                size = struct.unpack('>II', data[:8])
            if kind == b'IEND':
                break
        check(size and min(size) > 0, path)
        return size


def report(folder, total):
    text = next(folder.glob("*.html")).read_text()
    files = set(re.findall(r'(?:src|href)="截图/([^"]+\.png)"', text))
    check(len(files) == total, folder)
    for file in files:
        check(Path(file).name == file, file)
        size = png(folder / "截图" / file)
        for width, height in [(390, 844), (1440, 900)]:
            if file.endswith(f'-{width}.png'):
                check(size == (width, height), file)
                check(file[:-len(f'{width}.png')] + ('390.png' if width == 1440 else '1440.png') in files, file)
    return text, files


def mask(s):
    return re.sub(r'(?<!\d)(\d{3})\d{3,4}(\d{4})(?!\d)', r'\1***\2', html.unescape(s))


def match(questions, steps, ordered=True):
    hits = 0
    for key, group in questions.items():
        start = 0
        for q in group:
            pos = next((i for i, (k, x) in enumerate(steps)
                        if i >= start and key == k and x == q), None)
            check(pos is not None, f'{key} 第 {hits+1} 个核验点未匹配')
            if ordered:
                start = pos + 1
            hits += 1
    return hits


def audit(root, raw):
    a, b, c, d = [root / name for name in (
        '2026-12-17-助手修复复测', '2026-12-17-连续办理优化44组',
        '2026-12-15-千问38真实办理与UI', '2026-12-17-组织员工管理')]
    base = {x['id']: x['current'] for x in load('cases.json')['cases']}
    variants = load('repair-variants.json')
    flow = {k: v['questions'] for k, v in load('连续办理专项.json').items()}
    ha, fa = report(a, 882)
    hb, fb = report(b, 425)
    _, fc = report(c, 160)
    _, fd = report(d, 26)
    summary = rows(a / '分组复测.csv')
    check({r['组号']: int(r['原话数']) for r in summary} == {k: len(q) for k,q in base.items()}, '原集组数或句数')
    check(sum(int(r['步骤数']) for r in summary) == 302, '原集步骤')
    pairs = re.findall(r'<div class="row"><div><b>(.*?)</b>.*?href="截图/([^"]+)-1440.png"', ha)
    def published(prefix):
        return [(s.split('　')[0].rsplit('-',1)[0],mask(s.partition('　')[2]))
                for s, pic in pairs if pic.startswith(prefix)]
    continuous = [(i.rsplit('-',1)[0][:7] if i.startswith(('SAFE','FLOW')) else i.rsplit('-',1)[0],mask(q))
                  for i,q in re.findall(r'<small>([^　<]+)　[^<]*</small><h4>(.*?)</h4>', hb)]
    for qs, steps, ordered in [(base,published('done-'),True),(variants,published('repair-'),False),(flow,continuous,True)]:
        print('归档原话', match({k:list(map(mask,v)) for k,v in qs.items()}, steps, ordered))
    for g in load('阶段五映射.json'):
        for line in g['steps']:
            for width in (390,1440):
                pic = line.split()[0] + f'-{width}.png'
                check(pic in fc, pic)
    print('归档 PNG 校验', len(fa)+len(fb)+len(fc)+len(fd), '含第 5 项 70 步和组织员工 13 对截图')
    checks = rows(b / '界面检查.csv')
    check(len(checks)==358 and len({(r['步骤'],r['视口宽度']) for r in checks})==358,'界面步骤')
    for r in checks:
        check(int(r['横向溢出'])<=0 and not int(r['间距问题数']) and r['成功图标同色']!='False',r['步骤'])
        check(any(f.endswith('-'+r['步骤']+'-'+r['视口宽度']+'.png') for f in fb), r['步骤'])
    calls = rows(b / '模型回执.csv')
    check(len(calls)==62 and len({r['供应商请求号'] for r in calls})==62,'回执')
    for r in calls:
        check(r['模型']=='qwen3.8-flash' and r['上游 HTTP']=='200' and r['供应商请求号'],r['步骤'])
        check(int(r['输入'])+int(r['输出'])==int(r['总计']) and 0<=int(r['命中缓存'])<=int(r['输入']),r['步骤'])
    print('连续办理界面测量',len(checks),'回执',len(calls),'Token',sum(int(r['总计']) for r in calls))
    usage = rows(a / '用量核验.csv')
    check(len(usage)==sum(int(r['请求数']) for r in summary)==151,'请求量')
    total = Decimal(0)
    ledger = Counter()
    for r in usage:
        i,h,o,price,ip,hp,op = (Decimal(r[k]) for k in '输入 命中 输出 参考元 输入单价 命中单价 输出单价'.split())
        check(0<=h<=i and o>=0 and price==((i-h)*ip+h*hp+o*op)/1000000,r['序号'])
        total += price
        ledger[i,h,o] += 1
    print('按历史单价复算',len(usage),'笔',total,'元，输入／命中／输出',*[sum(t[j]*n for t,n in ledger.items()) for j in range(3)])
    if not raw:
        print('未指定原始记录目录，仅核对归档证据')
        return
    for folder, ds, qs, ordered in [
        ('xh17done','live gen random mgr emp safe more second cross',base,True),
        ('xh17repair','v1 v2 v3 v4 v5 morefix',variants,False),
        ('xh44','live gen rec batch',flow,True)]:
        steps = []
        for part in ds.split():
            for x in load(raw / folder / part / 'steps.json'):
                key = x['caseId']
                if folder=='xh44' and key.startswith(('SAFE','FLOW')):
                    key=key[:7]
                if x['run']:
                    steps.append((key,x['input']))
        print(folder,'未脱敏原话精确匹配', match(qs,steps,ordered))
    with (raw / 'xh17done/provider.jsonl').open() as f:
        values = [json.loads(line)['usage'] for line in f]
    check(ledger==Counter((v['prompt_tokens'],v.get('prompt_tokens_details',{}).get('cached_tokens',0),
                           v['completion_tokens'])for v in values),'上游用量与台账未匹配')
    print('供应商与台账数量及用量组合一致',len(values))


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--root',type=Path,default=HOME.parents[2]/'docs/验收')
    parser.add_argument('--raw',type=Path)
    args=parser.parse_args()
    audit(args.root,args.raw)
