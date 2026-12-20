import unittest
from agent import draft_rule,validate,trial,RULES
class Tests(unittest.TestCase):
    def test_all_rules(self):
        for k in RULES:
            d=draft_rule(k,'1250.50')
            self.assertEqual(len(validate(d['lines'],'1250.50')),2)
    def test_invalid(self):
        with self.assertRaises(ValueError): draft_rule('rent','-1')
        with self.assertRaises(ValueError): validate([{'account':'1000','debit':'10','credit':'0'},{'account':'4000','debit':'0','credit':'9'}])
        with self.assertRaises(ValueError): validate([{'account':'9999','debit':'10','credit':'0'},{'account':'4000','debit':'0','credit':'10'}])
    def test_trial(self):
        r=trial([draft_rule('capital','1000'),draft_rule('rent','200')])
        self.assertEqual(next(x['debit'] for x in r if x['account']=='1000'),'800')
if __name__=='__main__': unittest.main()

class LocalAITests(unittest.TestCase):
    def test_split_payment(self):
        from unittest.mock import patch, MagicMock
        from agent import ai_draft
        import json
        result={"message":{"content":json.dumps({"lines":[{"account":"1500","debit":"50000","credit":"0"},{"account":"1000","debit":"0","credit":"20000"},{"account":"2000","debit":"0","credit":"30000"}],"note":"Check invoice."})}}
        response=MagicMock();response.__enter__.return_value=response;response.read.return_value=json.dumps(result).encode()
        with patch("agent.urllib.request.urlopen",return_value=response) as request:
            draft=ai_draft("Equipment 50000 partly paid cash","50000")
            self.assertEqual(len(draft["lines"]),3)
            self.assertIn("127.0.0.1:11434",request.call_args.args[0].full_url)
    def test_reject_invalid_ai_entry(self):
        from unittest.mock import patch,MagicMock
        from agent import ai_draft
        import json
        result={"message":{"content":json.dumps({"lines":[{"account":"1500","debit":"50000","credit":"0"},{"account":"1000","debit":"0","credit":"20000"}],"note":"Bad."})}}
        response=MagicMock();response.__enter__.return_value=response;response.read.return_value=json.dumps(result).encode()
        with patch("agent.urllib.request.urlopen",return_value=response):
            with self.assertRaises(ValueError):
                ai_draft("Equipment","50000")

class RecoveryTests(unittest.TestCase):
    def test_customer_recovery(self):
        from unittest.mock import patch,MagicMock
        from agent import ai_draft
        import json
        r=MagicMock();r.__enter__.return_value=r;r.read.return_value=json.dumps({"message":{"content":json.dumps({"lines":[],"note":"Debit cash and credit AR."})}}).encode()
        with patch("agent.urllib.request.urlopen",return_value=r):
            d=ai_draft("The company received SAR 15,000 from a customer to settle an outstanding invoice.","15000")
            self.assertEqual(d["lines"][0]["account"],"1000")
            self.assertEqual(d["lines"][1]["account"],"1100")
            self.assertIn("Rules-assisted",d["source"])
    def test_retry(self):
        from unittest.mock import patch,MagicMock
        from agent import ai_draft
        import json
        responses=[]
        for p in [{"lines":[],"note":"Missing."},{"lines":[{"account":"1500","debit":"50000","credit":"0"},{"account":"1000","debit":"0","credit":"50000"}],"note":"Bought equipment."}]:
            r=MagicMock();r.__enter__.return_value=r;r.read.return_value=json.dumps({"message":{"content":json.dumps(p)}}).encode();responses.append(r)
        with patch("agent.urllib.request.urlopen",side_effect=responses) as req:
            d=ai_draft("Bought equipment for cash","50000")
            self.assertEqual(req.call_count,2)
            self.assertIn("retried",d["source"])
