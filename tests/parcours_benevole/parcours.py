import json,sys,base64,http.server,threading,functools
from playwright.sync_api import sync_playwright
OUT=sys.argv[1]; BTQ=sys.argv[2] if len(sys.argv)>2 else 'B1'
import os; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
base='http://127.0.0.1:%d/index.html'%srv.server_port
P=json.load(open(os.environ['CRM_JSON']))['03_PRODUITS']; h=P[0]; ix={k:i for i,k in enumerate(h)}
import re,unicodedata
slug=lambda n: re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFD',n.lower()).encode('ascii','ignore').decode()).strip('-')
def cat(b):
    o=[]
    for r in P[1:]:
        if not r[ix['produit']] or r[ix['actif']] is False: continue
        o.append(dict(id=slug(r[ix['produit']]),ref=r[ix['ref_boutique']],nom=r[ix['produit']],categorie=r[ix['categorie']],prix_vente=r[ix['prix_vente']] or 0,cout=0,stock=r[ix['stock_'+b]] or 0,actif=True))
    return o
def route(rt):
    u=rt.request.url; b='B2' if 'boutique=B2' in u else 'B1'
    if 'get_catalogue' in u: d=dict(status='ok',app='boutique',boutique=b,produits=cat(b))
    elif 'get_abonnes' in u: d=dict(status='ok',app='boutique',remise=.1,abonnes=[])
    elif 'get_retraits' in u: d=dict(status='ok',app='boutique',retraits=[])
    else: d=dict(status='ok',recus=[])
    rt.fulfill(status=200,content_type='application/json',body=json.dumps(d),headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox']); cx=br.new_context(viewport=dict(width=1280,height=752),has_touch=True,locale='fr-FR',timezone_id='Europe/Paris',service_workers='block')
    pg=cx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.route('https://script.google.com/**',route)
    n=[0]
    def shot(name):
        pg.wait_for_timeout(350); n[0]+=1; pg.screenshot(path='%s/%02d_%s.png'%(OUT,n[0],name))
        r=pg.evaluate('''()=>{const v=e=>{const r=e.getBoundingClientRect();if(!(r.width>0&&r.height>0&&r.top<innerHeight&&r.left<innerWidth))return 0;const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t&&(e===t||e.contains(t)||t.contains(e))?r:0};
        const o=[];document.querySelectorAll('button,input,textarea,select').forEach(e=>{const r=v(e);if(r&&(r.height<44||r.width<44))o.push((e.textContent.trim().slice(0,28)||e.id)+' '+Math.round(r.width)+'x'+Math.round(r.height))});
        const f={};const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const t=w.currentNode;if(!t.textContent.trim())continue;const e=t.parentElement,r=v(e);if(!r)continue;const s=parseFloat(getComputedStyle(e).fontSize);if(s<16)f[s]=(f[s]||[]).concat(t.textContent.trim().slice(0,30))}
        return {petits:o,texte:f}}''')
        print(name,json.dumps({'petits':r['petits'],'texte<14':{k:v[:6] for k,v in r['texte'].items()}},ensure_ascii=False))
    pg.goto(base); pg.wait_for_timeout(600)
    pg.evaluate("selB('%s')"%BTQ); pg.fill('#cNom','Grand Public' if BTQ=='B1' else 'VIP'); pg.fill('#cUrl','https://script.google.com/macros/s/x/exec'); pg.fill('#cContact','Clément — 06 00 00 00 00'); pg.evaluate('vCfg()'); pg.click('#cBtn'); pg.wait_for_timeout(500)
    pg.evaluate('syncCat()'); pg.wait_for_timeout(1500); pg.evaluate('rHome()'); shot('accueil')
    pg.click('#hCtaBtn'); pg.wait_for_timeout(300); pg.fill('#mAdv','Chaumont'); pg.fill('#mBen','Marie'); pg.fill('#mFond','30'); shot('nouveau_match')
    pg.evaluate('createSess()'); pg.wait_for_timeout(500); shot('apres_ouverture')
    ok=[0]
    def T(c,m):
        print('  OK ' if c else '  ÉCHEC ',m); ok[0]+=0 if c else 1
    ferme=lambda: pg.evaluate("document.querySelectorAll('.ov.on').forEach(e=>e.classList.remove('on'))")
    txt=lambda q: pg.locator(q).inner_text()
    vis=lambda q: pg.locator(q).is_visible()
    T('billet' in txt('#ob0'),'tutoriel : billet en premier')
    for i in range(4): pg.click('#obCta'); 
    pg.wait_for_timeout(300); T(vis('#ov-briefing'),'briefing après le tutoriel'); shot('briefing')
    pg.click('#ov-briefing .btn-p'); shot('caisse_vide')
    q='.ptile:not(.rupt):not(.gp)'
    for k in (0,1,2,5): pg.locator(q).nth(k).click()
    shot('panier_4_articles')
    nb=pg.evaluate("[...document.querySelectorAll('#pItems .pi')].filter(e=>{const a=e.getBoundingClientRect(),b=document.getElementById('pItems').getBoundingClientRect();return a.top>=b.top-1&&a.bottom<=b.bottom+1}).length"); T(nb>=3,'%d lignes de panier entières visibles sur 4'%nb)
    pg.click('.pb-cb'); shot('cb'); a=txt('#cbAmt')
    pg.evaluate("billet={valide:true,tarif:'Tribune',prenom:'Léa',barcode:'X'};rPan();rPayScan();majPaiementEnCours()"); shot('cb_montant_change')
    T(vis('#cbNew') and txt('#cbAmt')!=a and pg.locator('#cbYes').is_disabled(),'scan après coup : nouveau montant signalé, bouton bloqué un instant')
    pg.wait_for_timeout(2700); pg.click('#cbYes'); pg.wait_for_timeout(600); shot('vente_faite'); T(vis('#undo') and '€' in txt('#undoL'),'annuler : montant affiché')
    pg.locator(q).nth(1).click(); T(not vis('#undo'),'annuler : caché dès le client suivant')
    pg.click('.pb-esp'); T(not vis('#undo'),'annuler : caché pendant les espèces')
    tot=pg.evaluate('pendV.tot')
    pg.evaluate('setBillet(5)'); shot('especes_insuffisant'); T('manque' in txt('#eManque'),'il manque : '+txt('#eManque'))
    pg.evaluate('espEffacer()'); B=pg.locator('.bills .nk'); pg.evaluate('setBillet(50);setBillet(50)'); T('50,00' in txt('#eGv'),'double toucher sur 50 € : compté une fois'); B.nth(2).click(); T('70,00' in txt('#eGv'),'50 + 20 = '+txt('#eGv')); shot('especes_50_20')
    B.nth(7).click(); B.nth(8).click(); T('71,50' in txt('#eGv'),'pièces : 70 + 1 € + 50 c = '+txt('#eGv')); shot('especes_pieces'); pg.click('.np .nk:nth-child(2)'); T('2,00' in txt('#eGv'),'clavier après billets : repart de zéro')
    pg.evaluate('espEffacer()')
    for c in '5020': pg.evaluate("nk('%s')"%c)
    T(pg.locator('#nkOk').is_disabled(),'5 020 € reçus : bloqué'); pg.evaluate('espEffacer()'); pg.click('.exact'); pg.wait_for_timeout(200); pg.click('#nkOk'); pg.wait_for_timeout(600)
    pg.click('#undo'); shot('annuler_confirmation'); v=pg.evaluate('sTx'); pg.click('#demN'); T(pg.evaluate('sTx')==v,'non : vente gardée')
    pg.click('#undo'); pg.click('#demO'); pg.wait_for_timeout(500); T(pg.evaluate('sTx')==v-1,'oui : vente annulée'); shot('reprendre'); pg.click("text=Reprendre cet article"); T(pg.evaluate('Object.keys(pan).length')==1,'article repris d\'un toucher'); pg.evaluate('viderPan()'); pg.evaluate("payer"); pg.locator(q).nth(1).click(); pg.evaluate("payer('Offert')"); pg.click('#ov-offert .motif'); pg.wait_for_timeout(500); bb=pg.locator(q).nth(0); bb.click(); T(pg.evaluate('Object.keys(pan).length')==0,'juste après une vente : toucher ignoré'); pg.wait_for_timeout(700); pg.click('#undo'); T('offert' in txt('#demT').lower() and 'Aucun argent' in txt('#demX'),'annuler un offert : pas d\'argent à rendre'); shot('annuler_offert'); pg.click('#demO'); pg.wait_for_timeout(500)
    pg.evaluate('viderPan()'); pg.wait_for_timeout(900); pg.locator(q).nth(0).click()
    pg.evaluate("pan['DIV1']={id:'DIV1',k:'DIV1',nom:'Divers – Bonnet',ref:'DIVERS',categorie:'Divers',prix_vente:18,qty:1,src:''};billet={valide:true,tarif:'Tribune',barcode:'Y'};rPan()")
    av=pg.evaluate('totaux(Object.values(pan),billet).net'); st=pg.evaluate("prods.map(p=>stockOf(p)).join()"); pg.evaluate("payer('CB')"); pg.wait_for_timeout(1400); pg.click('#cbYes'); pg.wait_for_timeout(900); pg.click('#undo'); pg.dblclick('#demO'); pg.wait_for_timeout(900)
    T(pg.evaluate('Object.keys(pan).length')==0,'double toucher sur « Oui, annuler » : rien ajouté'); pg.click('text=Reprendre ces 2 articles'); T(pg.evaluate("(()=>{const g=billet;_repr={items:[],billet:{barcode:'vieux'}};billet={barcode:'neuf'};reprendreArticles();const k=billet.barcode;billet=g;rPan();return k})()")=='neuf','billet scanné entre-temps : gardé'); ap=pg.evaluate('totaux(Object.values(pan),billet).net')
    T(av==ap and pg.evaluate("prods.map(p=>stockOf(p)).join()")==st,'reprise à l\'identique, remise et bonnet compris : %s = %s'%(av,ap)); pg.evaluate('viderPan()')
    pg.locator(q).nth(0).click(); pg.evaluate('ouvrirEsp()'); pg.evaluate("for(const c of '60')nk(c)"); pg.evaluate('setBillet(1)'); T('61,00' in txt('#eGv'),'60 au clavier puis 1 € = '+txt('#eGv')); pg.evaluate('espEffacer()')
    pg.evaluate("setExact();setBillet(100)"); T('100,00' in txt('#eGv'),'« Compte juste » puis 100 € = '+txt('#eGv')); pg.wait_for_timeout(350); pg.evaluate('setBillet(100)'); T('100,00' in txt('#eGv'),'second toucher sur 100 € à 350 ms : ignoré')
    pg.evaluate("setExact();nk('5')"); T(txt('#eGv').startswith('5,00'),'« Compte juste » puis clavier : repart de zéro'); pg.evaluate('espEffacer();pendV.tot=195')
    for _ in range(4): pg.evaluate('setBillet(50)'); pg.wait_for_timeout(260)
    T('200,00' in txt('#eGv'),'4 billets de 50 € touchés vite = '+txt('#eGv')); pg.evaluate("ss('s-cai')"); pg.evaluate('viderPan()')
    pg.locator('.ptile.rupt').first.click(force=True); shot('article_epuise'); ferme(); pg.evaluate('viderPan()')
    if BTQ=='B2': pg.locator('.ptile.gp').first.click(); shot('course'); pg.evaluate('courseOui()'); pg.evaluate("payer('CB')"); pg.wait_for_timeout(1400); pg.click('#cbYes'); pg.wait_for_timeout(700); shot('course_en_attente'); T(vis('#btnCourses'),'VIP : bandeau '+txt('#btnCourses'))
    pg.evaluate('viderPan()'); pg.evaluate('ouvrirScanner()'); shot('scan'); pg.evaluate('fermerScanner()'); pg.wait_for_timeout(3000)
    pg.click('.minor button:last-child'); shot('plus'); pg.click("text=Changer de bénévole"); pg.fill('#relNom','Thomas'); pg.fill('#relNote','Plus de maillot M au stand'); shot('relais'); pg.click('#ov-relais .btn-q'); pg.evaluate('ouvrirRelais()'); T(pg.input_value('#relNom')=='Thomas','relais annulé puis rouvert : prénom gardé'); pg.click('#ov-relais .btn-p'); pg.wait_for_timeout(400); T('pas compté' in txt('#demT'),'relais : comptage demandé'); pg.click('#demN'); att=pg.evaluate("dAll('ventes').then(v=>totauxCloture(v).esp+FOND_CAISSE)"); pg.fill('#relEsp',str(att-5)); pg.click('#ov-relais .btn-p'); pg.wait_for_timeout(400); T('manque' in txt('#demT') and '5,00' in txt('#demT'),'relais : '+txt('#demT')); shot('relais_ecart'); pg.click('#demO'); pg.wait_for_timeout(400); T('Thomas' in txt('#caiMat'),'relais : '+txt('#caiMat')); shot('relais_mot'); T(not vis('#demO'),'mot du relais : un seul bouton'); pg.click('#demN'); pg.wait_for_timeout(200); shot('relais_tuto'); pg.click('#demO'); T(vis('#s-ob'),'tutoriel proposé au relais'); pg.evaluate('obSkip()')
    pg.evaluate('showHistorique()'); pg.wait_for_timeout(300); pg.locator("text='Signaler'").first.click(); shot('signaler'); pg.click('text=Mauvais montant'); pg.wait_for_timeout(400); shot('dernieres_ventes'); T(vis('text=Signalé : Mauvais montant'),'erreur signalée, par vente, avec motif'); ferme()
    pg.locator(q).nth(0).click(); pg.evaluate('demanderQuitter()'); shot('quitter'); T(vis('#quitPan'),'quitter : panier vidé annoncé'); ferme(); pg.evaluate('viderPan()')
    pg.evaluate('showHelp()'); T('maillot M' in txt('#helpNote'),'mot du relais relisible dans l\'aide'); shot('aide'); pg.evaluate('closeHelp()')
    pg.evaluate('showRecap()'); shot('fin_recap'); T(not vis('#espHigh'),'récap : pas de montant du tiroir avant comptage'); pg.evaluate('ouvrirCloture()'); shot('cloture'); T(not vis('#cloAtt') and 'tablette' not in txt('#cloCtlRows'),'clôture : montant attendu caché'); T('Relais' in txt('#cloErr'),'écart du relais rappelé'); T('Mauvais montant' in txt('#cloErr') and pg.input_value('#cloNote')=='','erreur à part, pour le responsable')
    pg.fill('#cloEspC','20'); pg.click("text='Confirmer la clôture →'"); pg.wait_for_timeout(300); T(vis('#cloAtt') and not vis('#ov-dem'),'écart : montant montré, recomptage demandé'); shot('cloture_comptee'); pg.click("text='Confirmer la clôture →'"); shot('cloture_verification'); T(BTQ=='B1' or 'pas encore remis' in txt('#demX'),'course en attente annoncée'); T('écart' in txt('#demX'),'écart annoncé avant de fermer'); pg.click('#demN'); T(vis('#ov-cloture'),'retour à la clôture'); pg.click('#ov-cloture .btn-q'); pg.evaluate('ouvrirCloture()'); pg.wait_for_timeout(300); T(pg.input_value('#cloEspC')=='20','clôture rouverte : saisie gardée')
    pg.evaluate("(async()=>{window._e=[errRelais({releves:[{de:'A',vers:'B',ecart_esp:null}]})[0],errRelais({releves:[{de:'A',vers:'B',ecart_esp:0,premier_comptage:25,esp_comptees:30}]})[0]]})()"); e=pg.evaluate('_e'); T('non compté' in e[0] and '25,00' in e[1],'relais : non compté et recompté visibles'); pg.evaluate("_cloT.tpe.forEach((t,i)=>{document.getElementById('cloTpe'+i).value=String(t.cb)});document.getElementById('cloEspC').value=String(_cloT.esp+30);document.querySelectorAll('.cloCk').forEach(e=>e.checked=true)"); pg.click("text='Confirmer la clôture →'"); pg.wait_for_timeout(700)
    
    if BTQ=='B2': T('pas encore remis' in txt('#demX'),'course : question posée'); pg.click('#demO'); pg.wait_for_timeout(600)
    T(vis('#s-home') and not vis('#undo') and not vis('#ov-dem'),'clôture juste : directe, sans question'); 
    c=pg.evaluate("dAll('sessions').then(s=>({c:s[0].controle,b:s[0].benevole,r:s[0].releves,st:s[0].statut}))"); T(c['c']['ecart_esp']==0 and c['st']=='clos' and c['b']=='Thomas','contrôle enregistré : écart 0, relais gardé'); T(c['c']['esp_premier_comptage']==20 and c['r'][0]['ecart_esp']==-5,'premier comptage et écart du relais gardés')
    T(vis('#errResp'),'accueil : à voir par le responsable'); shot('accueil_apres'); pg.evaluate("dAll('sessions').then(async l=>{l[0].statut='synchro';await dPut('sessions',l[0]);await rHome()})"); pg.wait_for_timeout(400); T(vis('#errResp'),'erreur encore visible après la synchro'); pg.click('#errResp button'); pg.wait_for_timeout(500); T(not vis('#errResp'),'responsable : vu'); pg.evaluate("ss('s-pilotage')"); shot('ecran_aide_stock'); pg.evaluate('goSync()'); shot('synchro'); print('ÉCHECS',ok[0])
    print('ERREURS JS',errs); br.close()
