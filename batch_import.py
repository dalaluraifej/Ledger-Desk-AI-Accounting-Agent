"""Read literal transaction input. No spreadsheet formulas are executed."""
import base64,csv,io,re,zipfile,posixpath
from datetime import date,timedelta
from decimal import Decimal,InvalidOperation
from xml.etree import ElementTree as ET

MAX_BYTES=2_000_000
MAX_ROWS=100
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
def xml(z,name):
    data=z.read(name)
    if b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():
        raise ValueError("XML declarations are not accepted.")
    return ET.fromstring(data)
def read_xlsx(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if len(z.infolist())>300 or sum(i.file_size for i in z.infolist())>15_000_000:
            raise ValueError("Workbook is too large.")
        wb=xml(z,'xl/workbook.xml'); sheet=wb.find('s:sheets/s:sheet',NS)
        if sheet is None: raise ValueError("Workbook has no sheets.")
        rid=sheet.get('{'+NS['r']+'}id')
        rels=xml(z,'xl/_rels/workbook.xml.rels')
        rel=next((r for r in rels if r.get('Id')==rid),None)
        if rel is None or rel.get('TargetMode')=='External': raise ValueError("Invalid sheet reference.")
        target=rel.get('Target','')
        path=posixpath.normpath(target.lstrip('/') if target.startswith('/') else 'xl/'+target)
        if not path.startswith('xl/worksheets/'): raise ValueError("Invalid worksheet path.")
        shared=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            shared=[''.join(t.text or '' for t in x.findall('.//s:t',NS)) for x in xml(z,'xl/sharedStrings.xml').findall('s:si',NS)]
        epoch=wb.find('s:workbookPr',NS)
        epoch1904=epoch is not None and epoch.get('date1904','0') in ('1','true')
        result=[]
        for row in xml(z,path).findall('s:sheetData/s:row',NS):
            cells={}
            for c in row.findall('s:c',NS):
                ref=c.get('r',''); m=re.match(r'([A-Z]+)',ref)
                if not m: continue
                col=0
                for ch in m.group(1): col=col*26+ord(ch)-64
                if col>32: continue
                if c.find('s:f',NS) is not None: val=None
                else:
                    typ=c.get('t','n'); v=c.findtext('s:v','',NS)
                    if typ=='s': val=shared[int(v)]
                    elif typ=='inlineStr': val=''.join(t.text or '' for t in c.findall('.//s:t',NS))
                    elif typ in ('e','b'): val=None
                    else: val=v
                cells[col-1]=val
            if cells: result.append((int(row.get('r','0')), [cells.get(i,'') for i in range(max(cells)+1)]))
            if len(result)>MAX_ROWS+15: raise ValueError("Import at most 100 transactions per file.")
        return result,epoch1904
def parse_date(v,epoch1904=False,excel=False):
    if v is None or str(v).strip()=="": raise ValueError("Date is missing.")
    s=str(v).strip()
    try: return date.fromisoformat(s[:10]).isoformat() if len(s)>=10 and (len(s)==10 or s[10]=='T') else date.fromisoformat(s).isoformat()
    except ValueError:
        if excel:
            try:
                n=Decimal(s)
                if n.is_finite() and n==int(n) and 1<=n<=100000:
                    return ((date(1904,1,1) if epoch1904 else date(1899,12,30))+timedelta(days=int(n))).isoformat()
            except (ValueError,InvalidOperation,OverflowError): pass
        raise ValueError("Use an Excel date or YYYY-MM-DD.")
def parse_import(filename,b64,amount,rules):
    if len(b64)>MAX_BYTES*2: raise ValueError("Maximum file size is 2 MB.")
    try: raw=base64.b64decode(b64,validate=True)
    except Exception: raise ValueError("File could not be decoded.")
    if len(raw)>MAX_BYTES: raise ValueError("Maximum file size is 2 MB.")
    excel=filename.lower().endswith('.xlsx')
    if excel:
        try: data,epoch=read_xlsx(raw)
        except (zipfile.BadZipFile,KeyError,ET.ParseError,IndexError,TypeError) as e: raise ValueError("Could not read XLSX workbook.")
    elif filename.lower().endswith('.csv'):
        try: data=list(enumerate(csv.reader(io.StringIO(raw.decode('utf-8-sig'))),1));epoch=False
        except (UnicodeError,csv.Error): raise ValueError("Save the CSV as UTF-8.")
    else: raise ValueError("Choose a .xlsx or .csv file.")
    rows=[(i,r) for i,r in data if any(v is None or str(v).strip() for v in r)]
    if not rows: raise ValueError("File is empty.")
    header=[str(x).strip().lower().replace(' ','_') for x in rows[0][1]]
    if len(set(header))!=len(header): raise ValueError("Column names must be unique.")
    required=['date','description','amount']
    if not all(k in header for k in required): raise ValueError("Header must contain date, description, amount; kind is optional.")
    if len(rows)-1>MAX_ROWS: raise ValueError("Import at most 100 transactions per file.")
    if len(rows)==1: raise ValueError("There are no transactions under the header.")
    records=[]
    for rownum,vals in rows[1:]:
        rec={'row':rownum,'date':'','description':'','amount':'','kind':'','error':''}
        def get(k): return vals[header.index(k)] if k in header and header.index(k)<len(vals) else ''
        try:
            if any(get(k) is None for k in required+['kind']): raise ValueError("Formula or error cell; replace it with a literal value.")
            rec.update(date=str(get('date')),description=str(get('description')).strip(),amount=str(get('amount')),kind=str(get('kind')).strip().lower())
            rec['date']=parse_date(rec['date'],epoch,excel)
            if not rec['description'] or len(rec['description'])>1000: raise ValueError("Description must be 1–1000 characters.")
            raw_amount=rec['amount'].strip()
            if ',' in raw_amount and not re.fullmatch(r'[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?',raw_amount): raise ValueError('Invalid thousands separators; use a decimal point.')
            rec['amount']=str(amount(raw_amount.replace(',','')))
            if rec['kind'] and rec['kind'] not in rules: raise ValueError("Unknown kind; use a supported code or leave blank for AI.")
        except (ValueError,InvalidOperation) as e: rec['error']=str(e)
        records.append(rec)
    return records
