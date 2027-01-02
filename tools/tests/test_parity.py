"""Tests for ``tools/parity.py`` (run: ``python3 -m unittest discover -s tools/tests``)."""

from __future__ import annotations

import contextlib
import importlib.util
import io
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures" / "parity"
SCRIPT = HERE.parent / "parity.py"

_spec = importlib.util.spec_from_file_location("parity", SCRIPT)
assert _spec is not None and _spec.loader is not None
parity = importlib.util.module_from_spec(_spec)
sys.modules["parity"] = parity
_spec.loader.exec_module(parity)

HEADER = "address\tname\ttopic\twg_location\tstatus\tsource\tnote\n"


def run(*argv: str) -> tuple[int, str]:
    """Run the script's main with arguments; return its exit code and stdout."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = parity.main(list(argv))
    return code, out.getvalue()


class ParityTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_sync_lists_open_rows_once_and_drops_settled_ones(self) -> None:
        todo, open_md = self.tmp / "TODO.md", self.tmp / "OPEN.md"
        todo.write_text("# To do\n\n- Already here: 0x20\n", encoding="utf-8")
        open_md.write_text("# Open\n", encoding="utf-8")
        rows = (
            "0x10\ta\tm.md\t\tdiffers\ts\tone\n"
            "0x20\tb\tm.md\t\tdiffers\ts\ttwo\n"
            "0x30\tc\tm.md\t\tguess\ts\tthree\n"
        )
        argv = ["--sync", "--ledger", str(self.ledger(HEADER + rows)), "--todo", str(todo),
                "--open", str(open_md), "--out", str(self.tmp / "PARITY.md")]
        self.assertEqual(run(*argv)[0], 0)
        first = todo.read_bytes(), open_md.read_bytes()
        run(*argv)
        self.assertEqual(first, (todo.read_bytes(), open_md.read_bytes()))
        self.assertIn(b"`0x10` a", first[0])
        self.assertNotIn(b"`0x20` b", first[0])
        self.assertIn(b"three", first[1])
        self.ledger(HEADER + "0x10\ta\tm.md\t\tmatches\ts\t\n")
        run(*argv)
        self.assertNotIn(b"`0x10` a", todo.read_bytes())

    def paths(self, ledger: Path) -> list[str]:
        return [
            "--ledger", str(ledger),
            "--todo", str(FIXTURES / "todo.md"),
            "--open", str(FIXTURES / "open.md"),
            "--out", str(self.tmp / "PARITY.md"),
        ]

    def ledger(self, body: str) -> Path:
        path = self.tmp / "ledger.tsv"
        path.write_text(body, encoding="utf-8")
        return path

    # Counts and percent

    def test_counts_per_status_and_topic(self) -> None:
        led = parity.parse_ledger(FIXTURES / "ledger.tsv")
        self.assertEqual(led.problems, [])
        statuses = sorted(r.status for r in led.rows)
        self.assertEqual(
            statuses,
            ["differs", "guess", "matches", "matches", "not_ported", "out_of_scope", "unread"],
        )
        code, _ = run(*self.paths(FIXTURES / "ledger.tsv"))
        self.assertEqual(code, 0)
        report = (self.tmp / "PARITY.md").read_text(encoding="utf-8")
        self.assertIn("| matches | 2 |", report)
        self.assertIn("| unread | 1 |", report)
        self.assertIn("| out_of_scope | 1 |", report)
        self.assertIn("| **all** | 7 |", report)
        self.assertIn("| magic.md | 0 | 1 | 1 | 0 | 1 | 0 | 3 | 0.0% |", report)
        self.assertIn("| cs_editor.md | 0 | 0 | 0 | 0 | 0 | 1 | 0 | n/a |", report)
        # Topics sorted.
        order = [line.split("|")[1].strip() for line in report.splitlines()
                 if line.startswith("| ") and line.split("|")[1].strip().endswith(".md")]
        self.assertEqual(order, sorted(order))

    def test_percent_counts_unread_in_scope(self) -> None:
        # 7 rows, 1 out of scope -> 6 in scope (the unread one included), 2 matched.
        code, out = run("--check", *self.paths(FIXTURES / "ledger.tsv"))
        self.assertEqual(code, 0)
        self.assertIn("7 rows, 6 in scope, 2 matched (33.3%), 1 unread", out)
        self.assertIn("In scope: 6. Matched: 2 (33.3%).", parity.render(
            parity.parse_ledger(FIXTURES / "ledger.tsv").rows, 7, 3,
            FIXTURES / "ledger.tsv", FIXTURES / "todo.md", FIXTURES / "open.md"))

    def test_todo_and_open_counts(self) -> None:
        self.assertEqual(parity.count_todo_guesses(FIXTURES / "todo.md"), 10)
        self.assertEqual(parity.count_open_rows(FIXTURES / "open.md"), 3)
        self.assertIsNone(parity.count_todo_guesses(self.tmp / "none.md"))
        _, out = run("--check", *self.paths(FIXTURES / "ledger.tsv"))
        self.assertIn("open guesses in TODO.md: 10; open rows in OPEN.md: 3", out)

    def test_todo_guess_rules(self) -> None:
        todo = self.tmp / "todo.md"
        todo.write_text(
            "- **Guesses to confirm or correct in Ghidra (Only work)**: one guess in prose.\n"
            "  - Still to do: a change, not a guess.\n"
            "- Guess: a lone guess.\n"
            "  - Guess: under a plain item, not counted on its own.\n"
            "- **Guesses to confirm or correct (Lua)**:\n"
            "  - A guess.\n"
            "- A guess in the middle of a line is not counted: Guess: no.\n",
            encoding="utf-8",
        )
        self.assertEqual(parity.count_todo_guesses(todo), 3)

    def test_deterministic_and_fresh(self) -> None:
        args = self.paths(FIXTURES / "ledger.tsv")
        run(*args)
        first = (self.tmp / "PARITY.md").read_bytes()
        run(*args)
        self.assertEqual((self.tmp / "PARITY.md").read_bytes(), first)
        self.assertNotIn(b"\r\n", first)
        self.assertEqual(run("--check-fresh", *args)[0], 0)
        (self.tmp / "PARITY.md").write_text("old\n", encoding="utf-8")
        code, out = run("--check-fresh", *args)
        self.assertEqual(code, 1)
        self.assertIn("is stale", out)
        (self.tmp / "PARITY.md").unlink()
        code, out = run("--check-fresh", *args)
        self.assertEqual(code, 1)
        self.assertIn("is missing", out)

    # Validation

    def test_unknown_status_fails(self) -> None:
        path = self.ledger(HEADER + "0x1\tA\tmagic.md\t\tmatched\t\t\n")
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 1)
        self.assertIn(f"{path}:2: unknown status 'matched'", out)

    def test_malformed_row_fails(self) -> None:
        path = self.ledger(HEADER + "0x1\tA\tmagic.md\tmatches\n" + "0x2\tB\tmagic.md\t\tmatches\t\t\n")
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 1)
        self.assertIn(f"{path}:2: expected 7 tab-separated fields, got 4", out)
        self.assertNotIn(":3:", out)

    def test_bad_header_fails(self) -> None:
        path = self.ledger("address,name,topic,wg_location,status,source,note\n")
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 1)
        self.assertIn(f"{path}:1: header must be exactly", out)

    def test_empty_status_needs_unread(self) -> None:
        path = self.ledger(
            HEADER
            + "0x1\tA\tmagic.md\t\t\t\tnot read yet\n"
            + "0x2\tB\tmagic.md\t\t\t\t Unread \n"
        )
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 1)
        self.assertIn(f"{path}:2: empty status is allowed only with note 'unread'", out)
        self.assertNotIn(":3:", out)

    def test_address_and_duplicates(self) -> None:
        path = self.ledger(
            HEADER
            + "4de380\tA\tmagic.md\t\tmatches\t\t\n"      # 2: no 0x
            + "0x0040ba10\tB\tmagic.md\t\tmatches\t\t\n"  # 3
            + "0x40BA10\tb\tmagic.md\t\tdiffers\t\t\n"    # 4: same as 3
            + "0x10-0x20\tC\tmagic.md\t\tmatches\t\t\n"   # 5: a range is fine
            + "\t\tmagic.md\t\tmatches\t\t\n"             # 6: neither address nor name
            + "0x30\tD\t\t\tmatches\t\t\n"                # 7: no topic
        )
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 1)
        self.assertIn(f"{path}:2: address '4de380' is not 0x", out)
        self.assertIn(f"{path}:4: duplicate of line 3", out)
        self.assertNotIn(":5:", out)
        self.assertIn(f"{path}:6: neither address nor name", out)
        self.assertIn(f"{path}:7: topic is empty", out)

    def test_report_refuses_bad_ledger(self) -> None:
        path = self.ledger(HEADER + "0x1\tA\tmagic.md\t\tbogus\t\t\n")
        code, _ = run(*self.paths(path))
        self.assertEqual(code, 1)
        self.assertFalse((self.tmp / "PARITY.md").exists())

    def test_crlf_and_bom_accepted(self) -> None:
        path = self.tmp / "ledger.tsv"
        path.write_bytes(("\ufeff" + HEADER + "0x1\tA\tmagic.md\t\tmatches\t\t\n").replace("\n", "\r\n").encode())
        code, out = run("--check", *self.paths(path))
        self.assertEqual(code, 0, out)
        self.assertIn("1 rows, 1 in scope, 1 matched (100.0%)", out)

    # A missing ledger

    def test_missing_ledger_says_so(self) -> None:
        missing = self.tmp / "PARITY_LEDGER.tsv"
        for mode in ([], ["--check"], ["--check-fresh"]):
            code, out = run(*mode, *self.paths(missing))
            self.assertEqual(code, 0, mode)
            self.assertIn("ledger not seeded yet", out)
            self.assertIn("open guesses in TODO.md: 10", out)
        self.assertFalse((self.tmp / "PARITY.md").exists())
        code, _ = run("--check", "--require-ledger", *self.paths(missing))
        self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
