import os, sys, subprocess, re
ORT='/opt/tvsmart/schluessel'
keys={}
for root,_,files in os.walk(ORT):
    for f in files:
        if f.endswith('.key'):
            p=os.path.join(root,f)
            der=subprocess.run(['openssl','pkey','-in',p,'-outform','DER'],capture_output=True).stdout
            txt=subprocess.run(['openssl','pkey','-in',p,'-text','-noout'],capture_output=True,text=True).stdout
            pem=open(p,'rb').read()
            body=[l for l in pem.split(b'\n') if l and not l.startswith(b'-----')]
            muster=[der[-32:] if b'ED25519' in pem.upper() or len(der)<100 else der[-64:]]
            # RSA: private exponent and primes
            for name in ('privateExponent','prime1','prime2'):
                m=re.search(name+r':\s*\n((?:\s+[0-9a-f:]+\n)+)',txt)
                if m:
                    h=re.sub(r'[^0-9a-f]','',m.group(1)); b=bytes.fromhex(h).lstrip(b'\x00')
                    muster.append(b[:48])
            muster += [l for l in body[:2] if len(l)>=40]
            keys[p]=muster
print('Schluessel:',len(keys))
for k,v in keys.items(): print(' ',k,'Muster',len(v))
def scan(path):
    try:
        data=open(path,'rb').read()
    except Exception as e:
        return None
    return [k for k,ms in keys.items() if any(m in data for m in ms)]
treffer=0; n=0
for ziel in sys.argv[1:]:
    if os.path.isfile(ziel):
        r=scan(ziel); n+=1
        print('DATEI',ziel,'TREFFER' if r else 'sauber', r or '')
        treffer+=bool(r)
    else:
        m=0
        for root,_,files in os.walk(ziel):
            for f in files:
                p=os.path.join(root,f)
                if os.path.islink(p) or not os.path.isfile(p): continue
                r=scan(p); m+=1
                if r: print('TREFFER',p,r); treffer+=1
        print('BAUM',ziel,m,'Dateien'); n+=m
print('GEPRUEFT',n,'TREFFER',treffer)