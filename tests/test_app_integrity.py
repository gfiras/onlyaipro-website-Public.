from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app.html"
SOURCE = APP.read_text(encoding="utf-8")

class AppIntegrityTests(unittest.TestCase):
    def test_required_application_sections_exist(self):
        for marker in (
            'id="authModal"', 'id="dashboard"', 'id="productModal"',
            'id="resetPasswordBtn"', 'id="saveNewPassword"',
            'supabase.auth.signUp(', 'supabase.auth.signInWithPassword(',
            'supabase.auth.resetPasswordForEmail(',
            "supabase.auth.updateUser({password:value})",
            "supabase.auth.onAuthStateChange",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, SOURCE)

    def test_no_service_role_credential_in_browser_source(self):
        self.assertNotRegex(SOURCE, re.compile(r"service_role|SERVICE_ROLE", re.I))

    def test_csv_formula_injection_guard_exists(self):
        self.assertIn(r"/^[\\s]*[=+@\\-]/", SOURCE)
        self.assertRegex(SOURCE, r"""s="'"+s""")

    def test_browser_database_access_uses_rls_scoped_workspace(self):
        self.assertIn(".eq('workspace_id',workspaceId)", SOURCE)
        self.assertIn("supabase.from('products').select('*')", SOURCE)

    def test_html_ids_are_unique(self):
        ids = re.findall(r'\bid="([^"]+)"', SOURCE)
        duplicates = sorted({value for value in ids if ids.count(value) > 1})
        self.assertEqual([], duplicates, f"Duplicate HTML ids: {duplicates}")

if __name__ == "__main__":
    unittest.main(verbosity=2)
