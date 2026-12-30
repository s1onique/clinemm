import os, sys
path = os.environ['FILE']
frm = os.environ['FROM']
to = os.environ['TO']
src = open(path, encoding='utf-8').read()
n = src.count(frm)
print('ANCHOR_COUNT=%d' % n)
if n == 1:
    open(path, 'w', encoding='utf-8').write(src.replace(frm, to))
    print('ABLATION_APPLIED')
