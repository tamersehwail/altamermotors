# python3 apply-online.py <live index.html> <out>: (re)inserts the phone-app panel and code into the online program
import sys,re,os
d=os.path.dirname(os.path.abspath(__file__));r=lambda f:open(os.path.join(d,f),encoding='utf8').read()
s=open(sys.argv[1],encoding='utf8').read()
s=re.sub(r' *<!--OFFLINE-->[\s\S]*?<!--/OFFLINE-->\n','',s);s=re.sub(r'/\*OFFLINE\*/[\s\S]*?/\*/OFFLINE\*/\n','',s)
def ins(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b+a if a.startswith('/*') else a+b)
ins('الإيداع والسحب، السيارات، توزيع الأرباح، والإعدادات.</p>\n',r('online-panel.html'))
ins('/* ---------- routing ---------- */\n',r('online-sync.js').replace('__CORE__',r('core.js')))
open(sys.argv[2],'w',encoding='utf8').write(s)
