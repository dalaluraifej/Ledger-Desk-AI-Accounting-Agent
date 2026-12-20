import unittest,base64,io,zipfile
from pathlib import Path
from batch_import import parse_import
from agent import amount,RULES,draft_rule,trial
def b64(x):return base64.b64encode(x).decode()
class BatchTests(unittest.TestCase):
    def test_csv_sample(self):
        raw=Path(__file__).with_name('sample_transactions.csv').read_bytes()
        rows=parse_import('example.csv',b64(raw),amount,RULES)
        self.assertEqual(len(rows),6);self.assertFalse(any(x['error'] for x in rows))
        regular=[draft_rule(r['kind'],r['amount']) for r in rows if r['kind']]
        self.assertEqual(len(regular),5)
        tb=trial(regular)
        self.assertNotIn('1100',[x['account'] for x in tb])
    def test_invalid(self):
        rows=parse_import('x.csv',b64(b'date,description,amount,kind\n2026-12-20,Test,-1,rent\n2026-12-20,Test,5,wrong\ninvalid,abc,2,rent\n'),amount,RULES)
        self.assertTrue(all(x['error'] for x in rows))
    def test_commas(self):
        rows=parse_import('x.csv',b64(b'date,description,amount,kind\n2026-12-20,Test,"12,5",rent\n2026-12-20,Test,"1,234.50",rent\n'),amount,RULES)
        self.assertTrue(rows[0]["error"]);self.assertEqual(rows[1]["amount"],"1234.50")
    def test_xlsx(self):
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            z.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>')
            z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
            z.writestr('xl/sharedStrings.xml','<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Cash receipt for outstanding invoice</t></si></sst>')
            z.writestr('xl/worksheets/sheet1.xml','''<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>date</t></is></c><c r="B1" t="inlineStr"><is><t>description</t></is></c><c r="C1" t="inlineStr"><is><t>amount</t></is></c><c r="D1" t="inlineStr"><is><t>kind</t></is></c></row><row r="2"><c r="A2"><v>46376</v></c><c r="B2" t="s"><v>0</v></c><c r="C2"><v>15000</v></c><c r="D2" t="inlineStr"><is><t>collect_receivable</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>2026-12-20</t></is></c><c r="B3" t="inlineStr"><is><t>formula row</t></is></c><c r="C3"><f>2+2</f><v>4</v></c></row></sheetData></worksheet>''')
        rows=parse_import('fixture.xlsx',b64(buf.getvalue()),amount,RULES)
        self.assertEqual(len(rows),2);self.assertEqual(rows[0]['amount'],'15000');self.assertFalse(rows[0]['error']);self.assertIn('Formula',rows[1]['error'])
if __name__=='__main__': unittest.main()
