import unittest
from agent import static_file


class StaticFiles(unittest.TestCase):
    def test_serves_shared_assets(self):
        for p in ('/assets/app.js', '/assets/engine.js', '/assets/styles.css', '/assets/favicon.svg', '/samples/sample_full_cycle.csv', '/assets/app.js?v=2', '/assets/fonts/newsreader-latin-opsz-normal.woff2'):
            self.assertIsNotNone(static_file(p), p)
        self.assertTrue(static_file('/assets/styles.css')[1].startswith('text/css'))

    def test_rejects_other_paths(self):
        for p in ('/assets/../agent.py', '/assets/%2e%2e/agent.py', '/assets/app.py', '/assets/', '/docs/index.html',
                  '/assets/sub/app.js', '/samples/../../reports.py', '/assets/missing.js', '/assets/.hidden.js'):
            self.assertIsNone(static_file(p), p)


if __name__ == '__main__':
    unittest.main()
