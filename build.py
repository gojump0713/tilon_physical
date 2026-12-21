# -*- coding: utf-8 -*-
"""src 폴더의 조각을 묶어 발표용 단일 HTML을 만든다.

사용법:  python build.py
결과물:  틸론_1차년도_산출물_공장적용_시나리오.html  (이 파일 하나만 있으면 열린다)
          _preview/sim_*.html                          (시뮬레이터만 따로 확인할 때)
"""
import base64, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
OUT = os.path.join(HERE, '틸론_1차년도_산출물_공장적용_시나리오.html')
SIMS = ['ingest', 'access', 'gpu', 'export']


def read(name):
    with open(os.path.join(SRC, name), encoding='utf-8') as f:
        return f.read()


def sections(text):
    """'@@이름' 줄로 나눈 조각을 사전으로 돌려준다."""
    out, key, buf = {}, None, []
    for line in text.split('\n'):
        m = re.match(r'^@@(\w+)\s*$', line)
        if m:
            if key:
                out[key] = '\n'.join(buf).strip('\n')
            key, buf = m.group(1), []
        else:
            buf.append(line)
    if key:
        out[key] = '\n'.join(buf).strip('\n')
    return out


def fill(template, values):
    return re.sub(r'\{\{(\w+)\}\}', lambda m: values.get(m.group(1), ''), template)


def build_sim(name, template, css, commonjs):
    sec = sections(read('sim_%s.html' % name))
    meta = json.loads(sec['meta'])
    values = dict(meta)
    values.update(css=css, commonjs=commonjs, style=sec.get('style', ''), scene=sec['scene'],
                  entity=sec['entity'], lower=sec['lower'], modal=sec['modal'], script=sec['script'])
    return fill(template, values)


def b64(data):
    return base64.b64encode(data).decode('ascii')


FONT_WEIGHTS = [(400, '4Regular'), (600, '6SemiBold'), (700, '7Bold'), (800, '8ExtraBold')]


def font_css(texts):
    """화면에 쓰인 글자만 남긴 Paperlogy(woff2)를 src/fonts에 만들고 @font-face 묶음을 돌려준다.

    글자가 바뀌었을 때만 다시 만든다. 원본 글꼴(Paperlogy-*.ttf)이나 fontTools가 없는 PC에서는
    이미 만들어 둔 src/fonts 파일을 그대로 쓴다(새로 쓴 글자는 대체 글꼴로 보인다).
    """
    outdir = os.path.join(SRC, 'fonts')
    os.makedirs(outdir, exist_ok=True)
    chars = ''.join(sorted(c for c in set(''.join(texts)) | set(map(chr, range(0x20, 0x7f))) if c >= ' '))
    listfile = os.path.join(outdir, 'chars.txt')
    outs = [os.path.join(outdir, 'Paperlogy-%d.woff2' % w) for w, _ in FONT_WEIGHTS]
    old = open(listfile, encoding='utf-8').read() if os.path.exists(listfile) else None
    if old != chars or not all(os.path.exists(p) for p in outs):
        dirs = [os.path.join(SRC, 'fonts_src'),
                os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Microsoft', 'Windows', 'Fonts'),
                os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts')]
        found = [next((p for p in (os.path.join(d, 'Paperlogy-%s.ttf' % s) for d in dirs) if os.path.exists(p)), None)
                 for _, s in FONT_WEIGHTS]
        try:
            from fontTools import subset
        except ImportError:
            subset = None
        if subset and all(found):
            for src_path, out in zip(found, outs):
                opt = subset.Options()
                opt.flavor, opt.layout_features, opt.name_IDs = 'woff2', ['*'], ['*']
                opt.recalc_timestamp = False
                font = subset.load_font(src_path, opt)
                sub = subset.Subsetter(opt)
                sub.populate(text=chars)
                sub.subset(font)
                subset.save_font(font, out, opt)
            with open(listfile, 'w', encoding='utf-8', newline='') as f:
                f.write(chars)
            print('글꼴 Paperlogy  %d자만 남겨 다시 만듦' % len(chars))
        else:
            print('글꼴 Paperlogy  원본 글꼴이나 fontTools가 없어 src/fonts의 기존 파일을 씁니다.')
    css = []
    for (weight, _), out in zip(FONT_WEIGHTS, outs):
        if os.path.exists(out):
            with open(out, 'rb') as f:
                css.append('@font-face{font-family:Paperlogy;font-style:normal;font-weight:%d;font-display:block;'
                           'src:url(data:font/woff2;base64,%s) format("woff2")}' % (weight, b64(f.read())))
    return '\n'.join(css)


def main():
    try:  # 한글 윈도우 콘솔(cp949)에서도 출력이 깨지지 않게 한다
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
    template, css, commonjs = read('sim_template.html'), read('sim_common.css'), read('sim_common.js')
    os.makedirs(os.path.join(HERE, '_preview'), exist_ok=True)
    docs = {}
    for name in SIMS:
        if not os.path.exists(os.path.join(SRC, 'sim_%s.html' % name)):
            print('건너뜀(파일 없음): sim_%s.html' % name)
            continue
        doc = build_sim(name, template, css, commonjs)
        docs[name] = b64(doc.encode('utf-8'))
        with open(os.path.join(HERE, '_preview', 'sim_%s.html' % name), 'w', encoding='utf-8') as f:
            f.write(doc)
        print('시뮬레이터 %-7s %7.1f KB' % (name, len(doc.encode('utf-8')) / 1024))

    if not os.path.exists(os.path.join(SRC, 'shell.html')):
        print('shell.html 없음 — 시뮬레이터 미리보기만 만들었습니다.')
        return
    figs = {}
    figdir = os.path.join(SRC, 'figs')
    for fn in sorted(os.listdir(figdir)):
        stem, ext = os.path.splitext(fn)
        if ext.lower() == '.png':
            with open(os.path.join(figdir, fn), 'rb') as f:
                figs[stem] = 'data:image/png;base64,' + b64(f.read())
    icons = {}
    icondir = os.path.join(SRC, 'icons')
    for fn in sorted(os.listdir(icondir)):
        stem, ext = os.path.splitext(fn)
        if ext.lower() == '.webp':
            with open(os.path.join(icondir, fn), 'rb') as f:
                icons[stem] = 'data:image/webp;base64,' + b64(f.read())
    content = json.loads(read('content.json'))
    bundle = json.dumps({'docs': docs, 'figs': figs, 'icons': icons, 'content': content}, ensure_ascii=False)
    bundle = bundle.replace('</', '<\\/')  # </script> 방지
    shell = read('shell.html')
    if '{{bundle}}' not in shell:
        sys.exit('shell.html에 {{bundle}} 자리가 없습니다.')
    fonts = font_css([read(fn) for fn in sorted(os.listdir(SRC)) if os.path.splitext(fn)[1] in ('.html', '.json', '.js')])
    html = shell.replace('{{fonts}}', fonts).replace('{{bundle}}', bundle)
    # index.html은 웹(GitHub Pages)에서 짧은 주소로 열기 위한 같은 내용의 사본
    for path in (OUT, os.path.join(HERE, 'index.html')):
        with open(path, 'w', encoding='utf-8') as f:
            f.write(html)
    print('완성: %s + index.html (%.2f MB)' % (os.path.basename(OUT), len(html.encode('utf-8')) / 1048576))


if __name__ == '__main__':
    main()
