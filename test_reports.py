import unittest
from decimal import Decimal as D
from io import BytesIO
from reports import build_reports,workbook,clean_entries
from agent import ACCOUNTS,validate,draft_rule

def entry(kind,amount,date='2026-12-20',**kw):
    return {**draft_rule(kind,amount),'date':date,'description':kind,**kw}
class ReportsTests(unittest.TestCase):
    def test_full_cycle(self):
        es=[entry('capital','100000'),entry('credit_inventory','35000'),entry('credit_sale','15000'),entry('collect_receivable','15000'),entry('rent','4000'),entry('cogs','9000'),entry('depreciation','1000'),entry('equipment','20000')]
        r=build_reports(es,ACCOUNTS,validate)
        s=r['summary'];self.assertEqual(s['profit'],D(1000));self.assertEqual(s['cash'],D(91000));self.assertEqual(s['assets'],D(136000));self.assertEqual(s['liabilities'],D(35000));self.assertEqual(s['equity'],D(101000));self.assertEqual(s['debit'],s['credit'])
        cf=dict(r['sheets']['Cash flow'][1:]);self.assertEqual(cf['Operating'],D(11000));self.assertEqual(cf['Investing'],D(-20000));self.assertEqual(cf['Financing'],D(100000));self.assertEqual(cf['Reconciliation difference'],D(0))
    def test_period_and_bank_transfer(self):
        es=[entry('capital','10000','2026-11-30'),entry('rent','1000'),entry('bank_deposit','3000'),entry('salary','500','2027-01-01')]
        r=build_reports(es,ACCOUNTS,validate,'2026-12-01','2026-12-31');self.assertEqual(r['summary']['profit'],D(-1000));self.assertEqual(r['summary']['cash'],D(9000));self.assertEqual(r['summary']['equity'],D(9000));self.assertEqual(dict(r['sheets']['Cash flow'][1:])['Opening cash'],D(10000))
    def test_duplicate_and_unclassified(self):
        e=entry('pay_supplier','200');r=build_reports([e,e],ACCOUNTS,validate)
        self.assertTrue(any('duplicate' in a for a in r['alerts']));self.assertEqual(dict(r['sheets']['Cash flow'][1:])['Unclassified'],D(-400))
        e['cashflow']='Investing';r=build_reports([e],ACCOUNTS,validate);self.assertEqual(dict(r['sheets']['Cash flow'][1:])['Investing'],D(-200))
    def test_reversal(self):
        e=entry('rent','200');rev={**e,'lines':[{**l,'debit':l['credit'],'credit':l['debit']} for l in e['lines']]}
        r=build_reports([e,rev],ACCOUNTS,validate);self.assertEqual(r['summary']['profit'],D(0));self.assertEqual(r['summary']['cash'],D(0))
    def test_dates_and_backup(self):
        e=entry('rent','200')
        with self.assertRaises(ValueError):build_reports([e],ACCOUNTS,validate,'2027-01-01','2026-01-01')
        with self.assertRaises(ValueError):clean_entries([{**e,'date':'2026-02-30'}],validate)
        self.assertEqual(clean_entries([e],validate)[0]['lines'],e['lines'])
    def test_xlsx(self):
        import zipfile
        from xml.etree import ElementTree as ET
        r=build_reports([entry('capital','1000')],ACCOUNTS,validate)
        data=workbook(r['sheets'])
        with zipfile.ZipFile(BytesIO(data)) as z:
            self.assertIsNone(z.testzip())
            for n in z.namelist():ET.fromstring(z.read(n))
        try:import openpyxl
        except ImportError:return
        wb=openpyxl.load_workbook(BytesIO(data));self.assertEqual(len(wb.sheetnames),9);self.assertEqual(wb['Income statement']['C4'].value,0)
        self.assertEqual(wb['Journal']['G2'].value,1000)
        self.assertEqual(wb['Journal']['G2'].data_type,'n')
    def test_excel_literal(self):
        from xml.etree import ElementTree as ET
        import zipfile
        data=workbook({'Test':[['Text'],['=1+1']]})
        with zipfile.ZipFile(BytesIO(data)) as z:
            root=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
            ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
            self.assertIsNone(root.find('.//s:f',ns))
if __name__=='__main__':unittest.main()
