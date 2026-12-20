"""Educational reports over validated approved journals, using exact decimals."""
from collections import defaultdict
from datetime import date
from decimal import Decimal as D
from io import BytesIO
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import escape
import re

CASH={'1000','1010'}
CATEGORIES=('Operating','Investing','Financing','Unclassified')
def account_type(code):
    return {'1':'Assets','2':'Liabilities','3':'Equity','4':'Revenue','5':'Expenses'}[code[0]]
def iso(v):
    if not isinstance(v,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',v): raise ValueError('Use dates in YYYY-MM-DD format.')
    return date.fromisoformat(v)
def clean_entries(entries,validate):
    if not isinstance(entries,list) or len(entries)>5000: raise ValueError('Expected at most 5,000 journals.')
    out=[]
    for i,e in enumerate(entries):
        iso(e['date'])
        desc=e.get('description','')
        if not isinstance(desc,str) or not desc.strip() or len(desc)>1000: raise ValueError(f'Invalid description in journal {i+1}.')
        category=e.get('cashflow','')
        if category not in ('',)+CATEGORIES: raise ValueError('Invalid cash flow classification.')
        out.append(dict(date=e['date'],description=desc,lines=validate(e['lines']),source=str(e.get('source','Imported'))[:300],cashflow=category,reference=str(e.get('reference',''))[:100],id=str(e.get('id',''))[:100],reversal_of=str(e.get('reversal_of',''))[:100]))
    return out
def signature(e):
    return (e['date'],tuple(sorted((l['account'],D(l['debit']),D(l['credit'])) for l in e['lines'])))
def cash_category(e):
    net=sum((D(l['debit'])-D(l['credit']) for l in e['lines'] if l['account'] in CASH),D(0))
    if not net:return D(0),''
    if e.get('cashflow'):return net,e['cashflow']
    # Only opposite-side accounts identify the source/use of cash.
    accounts={l['account'] for l in e['lines'] if l['account'] not in CASH and (D(l['debit'])-D(l['credit']))*net<0}
    groups=set()
    for a in accounts:
        if a in ('2000','2100','2200','2250'):groups.add('Unclassified')
        elif a in ('1500','1510','1600'):groups.add('Investing')
        elif a.startswith('3') or a=='2300':groups.add('Financing')
        elif a in ('1100','1200','1300','1400') or a.startswith(('4','5')):groups.add('Operating')
        else:groups.add('Unclassified')
    return net, next(iter(groups)) if len(groups)==1 else 'Unclassified'
def build_reports(entries,accounts,validate,start='',end=''):
    es=clean_entries(entries,validate)
    if start:iso(start)
    if end:iso(end)
    if start and end and start>end:raise ValueError('Start date must be before end date.')
    prior=[e for e in es if start and e['date']<start]
    period=[e for e in es if (not start or e['date']>=start) and (not end or e['date']<=end)]
    closing=defaultdict(D); opening=defaultdict(D); movement=defaultdict(D); flows=defaultdict(D)
    journals=[]; ledger=[]; alerts=[]; seen={}; unclassified=[]
    def add(d,e):
        for l in e['lines']:d[l['account']]+=D(l['debit'])-D(l['credit'])
    for e in prior:add(opening,e)
    closing.update(opening)
    for i,e in enumerate(es,1):
        if end and e['date']>end:continue
        key=signature(e)
        if key in seen and e in period:alerts.append(f'Possible duplicate: journals {seen[key]} and {i}. Verify supporting documents.')
        seen[key]=i
    running=defaultdict(D,opening)
    indexed=sorted(enumerate(es,1),key=lambda item:(item[1]['date'],item[0]))
    for i,e in indexed:
        if not ((not start or e['date']>=start) and (not end or e['date']<=end)):continue
        add(movement,e);add(closing,e)
        cf,cat=cash_category(e)
        if cat:flows[cat]+=cf
        if cat=='Unclassified':unclassified.append(i)
        for l in e['lines']:
            a=l['account']; debit=D(l['debit']);credit=D(l['credit']);running[a]+=debit-credit
            journals.append([i,e['date'],e['description'],e['reference'],a,accounts[a],debit,credit,e['source'],cat])
            ledger.append([a,accounts[a],i,e['date'],e['description'],debit,credit,max(running[a],D(0)),max(-running[a],D(0))])
    ledger.sort(key=lambda r:r[0])
    tb=[]; income=[]; bs=[]; rev=exp=D(0); assets=liabilities=equity=D(0)
    for a,name in sorted(accounts.items()):
        b=closing[a];m=movement[a]; typ=account_type(a)
        if b or opening[a] or m:
            tb.append([a,name,max(opening[a],D(0)),max(-opening[a],D(0)),max(b,D(0)),max(-b,D(0))])
        if typ=='Revenue' and m:income.append([typ,name,-m]);rev-=m
        if typ=='Expenses' and m:income.append([typ,name,m]);exp+=m
        if typ=='Assets' and b:bs.append([typ,name,b]);assets+=b
        if typ=='Liabilities' and b:bs.append([typ,name,-b]);liabilities-=b
        if typ=='Equity' and b:bs.append([typ,name,-b]);equity-=b
        if typ=='Assets' and b<0 and a!='1510':alerts.append(f'{name} has an unusual credit balance.')
        if typ=='Liabilities' and b>0:alerts.append(f'{name} has an unusual debit balance.')
    profit=rev-exp
    income.sort(key=lambda r:0 if r[0]=='Revenue' else 1)
    income += [['Total','Revenue',rev],['Total','Expenses',exp],['Total','Net income',profit]]
    cumulative_profit=-sum((v for a,v in closing.items() if a.startswith(('4','5'))),D(0))
    bs.append(['Equity','Cumulative unclosed earnings',cumulative_profit]);equity+=cumulative_profit
    bs.sort(key=lambda r:('Assets','Liabilities','Equity').index(r[0]))
    bs += [['Total','Assets',assets],['Total','Liabilities',liabilities],['Total','Equity',equity],['Total','Liabilities + equity',liabilities+equity],['Check','Difference',assets-liabilities-equity]]
    oc=sum((opening[a] for a in CASH),D(0));cc=sum((closing[a] for a in CASH),D(0))
    cf=[['Opening cash',oc]]+[[c,flows[c]] for c in CATEGORIES]+[['Net change',cc-oc],['Closing cash',cc],['Reconciliation difference',cc-oc-sum(flows.values(),D(0))]]
    if unclassified:alerts.append('Cash flow classification requires review: journal(s) '+', '.join(map(str,unclassified))+'. Set category in journal review or history.')
    if any(l['account']=='4000' and D(l['credit'])>0 for e in period for l in e['lines']) and not any(l['account']=='5000' and D(l['debit'])>0 for e in period for l in e['lines']):alerts.append('Sales exist without cost of goods sold. Confirm whether a separate COGS entry is needed.')
    deb=sum((r[4] for r in tb),D(0));cre=sum((r[5] for r in tb),D(0))
    tb.append(['','Total',sum((r[2] for r in tb),D(0)),sum((r[3] for r in tb),D(0)),deb,cre])
    sheets={
      'Journal':[['ID','Date','Description','Reference','Code','Account','Debit SAR','Credit SAR','Source','Cash flow']]+journals,
      'Ledger':[['Code','Account','Journal','Date','Description','Debit SAR','Credit SAR','Running debit','Running credit']]+ledger,
      'Trial balance':[['Code','Account','Opening debit','Opening credit','Closing debit','Closing credit']]+tb,
      'Income statement':[['Section','Account','SAR']]+income,
      'Balance sheet':[['Section','Account','SAR']]+bs,
      'Cash flow':[['Category','SAR']]+cf,
      'Review flags':[['Observation']]+[[a] for a in alerts],
      'Chart of accounts':[['Code','Account','Category']]+[[k,v,account_type(k)] for k,v in sorted(accounts.items())],
      'Report information':[['Item','Value'],['Start',start or 'All history'],['End',end or 'Latest recorded'],['Currency','SAR'],['Scope','Educational management reports; not statutory financial statements.'],['Cash flow','Direct method summary; review all unclassified entries and confirm classifications.'],['Accounting','No automatic VAT, closing entries or depreciation schedules.']]
    }
    return {'sheets':sheets,'summary':{'profit':profit,'cash':cc,'assets':assets,'liabilities':liabilities,'equity':equity,'debit':deb,'credit':cre,'journal_count':len(period)},'alerts':alerts}

def workbook(sheets):
    """Minimal standards-based XLSX, literal text and numeric values; no spreadsheet dependency."""
    def safe(s):return escape(re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]','',str(s)))
    def col(n):
        s=''
        while n:n,r=divmod(n-1,26);s=chr(65+r)+s
        return s
    ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    pkg='http://schemas.openxmlformats.org/package/2006/relationships'
    buf=BytesIO()
    with ZipFile(buf,'w',ZIP_DEFLATED) as z:
        overrides=''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1,len(sheets)+1))
        z.writestr('[Content_Types].xml',f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>{overrides}</Types>')
        z.writestr('_rels/.rels',f'<Relationships xmlns="{pkg}"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        names=''.join(f'<sheet name="{safe(n)}" sheetId="{i}" r:id="rId{i}"/>' for i,n in enumerate(sheets,1))
        z.writestr('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets>{names}</sheets></workbook>')
        links=''.join(f'<Relationship Id="rId{i}" Type="{rel}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1,len(sheets)+1))
        z.writestr('xl/_rels/workbook.xml.rels',f'<Relationships xmlns="{pkg}">{links}<Relationship Id="rId{len(sheets)+1}" Type="{rel}/styles" Target="styles.xml"/></Relationships>')
        z.writestr('xl/styles.xml',f'<styleSheet xmlns="{ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173B36"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
        for i,rows in enumerate(sheets.values(),1):
            widths=[]
            for j,h in enumerate(rows[0]):
                widths.append(min(56,max(14,len(str(h))+3,max((min(53,len(str(r[j]))) for r in rows if j<len(r)),default=0)+3)))
            cols=''.join(f'<col min="{j}" max="{j}" width="{w}" customWidth="1"/>' for j,w in enumerate(widths,1))
            data=[]
            for rn,row in enumerate(rows,1):
                cells=[]
                for cn,v in enumerate(row,1):
                    ref=col(cn)+str(rn)
                    if isinstance(v,(D,int)):cells.append(f'<c r="{ref}" s="{1 if rn==1 else 2 if isinstance(v,D) else 0}"><v>{v}</v></c>')
                    else:cells.append(f'<c r="{ref}" t="inlineStr" s="{1 if rn==1 else 0}"><is><t xml:space="preserve">{safe(v)}</t></is></c>')
                data.append(f'<row r="{rn}">{"".join(cells)}</row>')
            z.writestr(f'xl/worksheets/sheet{i}.xml',f'<worksheet xmlns="{ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>{cols}</cols><sheetData>{"".join(data)}</sheetData></worksheet>')
    return buf.getvalue()
